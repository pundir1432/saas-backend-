const User = require("../models/User");
const Organization = require("../models/Organization");
const Plan = require("../models/Plan");
const Subscription = require("../models/Subscription");
const ActivityLog = require("../models/ActivityLog");
const AppError = require("../utils/AppError");
const { parsePagination, buildSlug } = require("../utils/helpers");
const { recordActivity } = require("./activityLogService");

function sanitizeUser(userDoc) {
    const obj = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
    delete obj.password;
    return obj;
}

async function getAllOwners(query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { role: "owner" };

    if (query.search && query.search.trim()) {
        const keyword = query.search.trim();
        filter.$or = [
            { name: { $regex: keyword, $options: "i" } },
            { email: { $regex: keyword, $options: "i" } }
        ];
    }

    if (query.status && query.status.trim()) {
        filter.status = query.status.trim().toLowerCase();
    }

    const [owners, total] = await Promise.all([
        User.find(filter)
            .populate("organizationId", "name slug status industry")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
        User.countDocuments(filter)
    ]);

    const enrichedOwners = await Promise.all(
        owners.map(async (owner) => {
            const [teamCount, orgCount, activeSubscription] = await Promise.all([
                User.countDocuments({ ownerId: owner._id, role: { $ne: "owner" } }),
                Organization.countDocuments({ ownerId: owner._id }),
                Subscription.findOne({ ownerId: owner._id, status: { $in: ["active", "trialing"] } })
                    .populate("planId", "name slug priceMonthly priceYearly")
                    .sort({ createdAt: -1 })
            ]);

            return {
                ...sanitizeUser(owner),
                teamCount,
                orgCount,
                activeSubscription
            };
        })
    );

    return {
        owners: enrichedOwners,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
    };
}

async function getOwnerById(ownerId) {
    const owner = await User.findOne({ _id: ownerId, role: "owner" }).populate(
        "organizationId",
        "name slug status industry settings"
    );
    if (!owner) {
        throw new AppError("Owner not found", 404);
    }

    const [organizations, teamUsers, subscriptions, recentLogs] = await Promise.all([
        Organization.find({ ownerId: owner._id }).sort({ createdAt: -1 }),
        User.find({ ownerId: owner._id, role: { $ne: "owner" } })
            .populate("organizationId", "name slug")
            .sort({ createdAt: -1 }),
        Subscription.find({ ownerId: owner._id })
            .populate("planId")
            .populate("organizationId", "name slug")
            .sort({ createdAt: -1 }),
        ActivityLog.find({ ownerId: owner._id })
            .populate("actorId", "name email role")
            .sort({ createdAt: -1 })
            .limit(20)
    ]);

    return {
        owner: sanitizeUser(owner),
        organizations,
        teamUsers,
        subscriptions,
        recentLogs
    };
}

async function createOwner(payload, superAdminId, ipAddress = "") {
    const {
        name,
        email,
        password,
        organizationName,
        industry,
        planId,
        billingCycle = "monthly",
        status = "active"
    } = payload || {};

    if (!name?.trim() || !email?.trim() || !password) {
        throw new AppError("name, email, and password are required", 400);
    }
    if (password.length < 6) {
        throw new AppError("Password must be at least 6 characters", 400);
    }
    if (!["active", "inactive", "suspended", "pending"].includes(status)) {
        throw new AppError("Status must be active, inactive, suspended, or pending", 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
        throw new AppError("Email already registered", 409);
    }

    const owner = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password,
        role: "owner",
        status
    });

    const orgName = organizationName?.trim() || `${owner.name}'s Workspace`;
    const organization = await Organization.create({
        name: orgName,
        slug: buildSlug(orgName),
        ownerId: owner._id,
        industry: industry?.trim() || ""
    });

    owner.ownerId = owner._id;
    owner.organizationId = organization._id;
    await owner.save();

    let subscription = null;
    let targetPlan = null;

    if (planId) {
        targetPlan = await Plan.findOne({ _id: planId, isActive: true });
        if (!targetPlan) {
            throw new AppError("Selected plan not found or inactive", 404);
        }
    } else {
        targetPlan = await Plan.findOne({ slug: "free", isActive: true });
    }

    if (targetPlan) {
        const now = new Date();
        const periodEnd = new Date(now);
        const isFree = targetPlan.slug === "free" && !planId;

        if (isFree) {
            periodEnd.setDate(periodEnd.getDate() + 14);
        } else if (billingCycle === "yearly") {
            periodEnd.setFullYear(periodEnd.getFullYear() + 1);
        } else {
            periodEnd.setMonth(periodEnd.getMonth() + 1);
        }

        subscription = await Subscription.create({
            ownerId: owner._id,
            organizationId: organization._id,
            planId: targetPlan._id,
            status: isFree ? "trialing" : "active",
            billingCycle: billingCycle === "yearly" ? "yearly" : "monthly",
            amount: billingCycle === "yearly" ? targetPlan.priceYearly : targetPlan.priceMonthly,
            trialEndsAt: isFree ? periodEnd : null,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd
        });
    }

    await recordActivity({
        ownerId: owner._id,
        organizationId: organization._id,
        actorId: superAdminId,
        action: "OWNER_CREATED_BY_SUPER_ADMIN",
        resourceType: "Owner",
        resourceId: owner._id,
        details: { email: owner.email, organization: organization.name },
        ipAddress
    });

    return {
        owner: sanitizeUser(owner),
        organization,
        subscription
    };
}

async function updateOwner(ownerId, payload, superAdminId, ipAddress = "") {
    const owner = await User.findOne({ _id: ownerId, role: "owner" });
    if (!owner) {
        throw new AppError("Owner not found", 404);
    }

    const { name, email, password, status, organizationName, industry } = payload || {};

    if (email && email.trim()) {
        const normalizedEmail = email.trim().toLowerCase();
        const emailOwner = await User.findOne({ email: normalizedEmail, _id: { $ne: owner._id } });
        if (emailOwner) {
            throw new AppError("Email already registered", 409);
        }
        owner.email = normalizedEmail;
    }

    if (name && name.trim()) {
        owner.name = name.trim();
    }

    if (password) {
        if (password.length < 6) {
            throw new AppError("Password must be at least 6 characters", 400);
        }
        owner.password = password;
        owner.tokenVersion = (owner.tokenVersion || 0) + 1;
    }

    if (status !== undefined) {
        if (!["active", "inactive", "suspended", "pending"].includes(status)) {
            throw new AppError("Status must be active, inactive, suspended, or pending", 400);
        }
        if (status !== "active") {
            owner.tokenVersion = (owner.tokenVersion || 0) + 1;
        }
        owner.status = status;
    }

    await owner.save();

    if (owner.organizationId && (organizationName?.trim() || industry !== undefined)) {
        const org = await Organization.findById(owner.organizationId);
        if (org) {
            if (organizationName?.trim()) org.name = organizationName.trim();
            if (industry !== undefined) org.industry = String(industry).trim();
            await org.save();
        }
    }

    await recordActivity({
        ownerId: owner._id,
        organizationId: owner.organizationId,
        actorId: superAdminId,
        action: "OWNER_UPDATED_BY_SUPER_ADMIN",
        resourceType: "Owner",
        resourceId: owner._id,
        details: { email: owner.email, status: owner.status },
        ipAddress
    });

    return sanitizeUser(owner);
}

async function updateOwnerStatus(ownerId, status, superAdminId, ipAddress = "") {
    if (!["active", "inactive", "suspended"].includes(status)) {
        throw new AppError("Status must be active, inactive, or suspended", 400);
    }

    const owner = await User.findOne({ _id: ownerId, role: "owner" });
    if (!owner) {
        throw new AppError("Owner not found", 404);
    }

    owner.status = status;
    if (status !== "active") {
        // Bumping tokenVersion immediately invalidates active owner tokens (auto-logout)
        owner.tokenVersion = (owner.tokenVersion || 0) + 1;
    }
    await owner.save();

    await recordActivity({
        ownerId: owner._id,
        organizationId: owner.organizationId,
        actorId: superAdminId,
        action: status === "active" ? "OWNER_ACTIVATED" : "OWNER_DEACTIVATED",
        resourceType: "Owner",
        resourceId: owner._id,
        details: { status, tokenVersion: owner.tokenVersion },
        ipAddress
    });

    return sanitizeUser(owner);
}

async function deleteOwner(ownerId) {
    const owner = await User.findOne({ _id: ownerId, role: "owner" });
    if (!owner) {
        throw new AppError("Owner not found", 404);
    }

    await Promise.all([
        ActivityLog.deleteMany({ ownerId: owner._id }),
        Subscription.deleteMany({ ownerId: owner._id }),
        Organization.deleteMany({ ownerId: owner._id }),
        User.deleteMany({ ownerId: owner._id }),
        User.deleteOne({ _id: owner._id })
    ]);

    return sanitizeUser(owner);
}

module.exports = {
    getAllOwners,
    getOwnerById,
    createOwner,
    updateOwner,
    updateOwnerStatus,
    deleteOwner
};
