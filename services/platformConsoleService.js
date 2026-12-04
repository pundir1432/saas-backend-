const Tenant = require("../models/Tenant");
const User = require("../models/User");
const Plan = require("../models/Plan");
const Subscription = require("../models/Subscription");
const PlatformBilling = require("../models/PlatformBilling");
const FeatureFlag = require("../models/FeatureFlag");
const Property = require("../models/Property");
const Outlet = require("../models/Outlet");
const Order = require("../models/Order");
const Session = require("../models/Session");
const AuditEvent = require("../models/AuditEvent");
const SecurityEvent = require("../models/SecurityEvent");
const AppError = require("../utils/AppError");
const { parsePagination, buildSlug } = require("../utils/helpers");
const { recordAudit, recordSecurityEvent } = require("./auditService");
const { emitForceLogout } = require("../utils/kitchenEvents");

function sanitizeUser(doc) {
    const obj = doc.toObject ? doc.toObject() : { ...doc };
    delete obj.passwordHash;
    delete obj.mfaSecret;
    return obj;
}

async function listTenants(query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = {};
    if (query.status) filter.status = query.status;
    if (query.businessType) filter.businessType = query.businessType;
    if (query.search?.trim()) {
        const regex = { $regex: query.search.trim(), $options: "i" };
        filter.$or = [{ name: regex }, { slug: regex }, { billingEmail: regex }];
    }

    const [tenants, total] = await Promise.all([
        Tenant.find(filter)
            .populate("ownerUserId", "name email phone status lastLogin")
            .populate("planId", "name slug priceMonthly priceYearly")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
        Tenant.countDocuments(filter)
    ]);

    return { tenants, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
}

async function createTenantWithOwner(payload, platformUser, ipAddress = "") {
    const {
        tenantName,
        businessType = "multi_concept",
        gstin = "",
        stateCode = "",
        ownerName,
        ownerEmail,
        ownerPhone = "",
        ownerPassword,
        planId,
        billingCycle = "monthly"
    } = payload || {};

    if (!tenantName?.trim() || !ownerName?.trim() || !ownerEmail?.trim() || !ownerPassword) {
        throw new AppError(
            "tenantName, ownerName, ownerEmail, and ownerPassword are required",
            400
        );
    }
    if (ownerPassword.length < 6) {
        throw new AppError("ownerPassword must be at least 6 characters", 400);
    }

    const normalizedEmail = ownerEmail.trim().toLowerCase();
    const existingOwner = await User.findOne({ email: normalizedEmail });
    if (existingOwner) {
        throw new AppError("Owner email already registered", 409);
    }

    let plan = null;
    if (planId) {
        plan = await Plan.findOne({ _id: planId, isActive: true });
        if (!plan) throw new AppError("Selected plan not found", 404);
    } else {
        plan = await Plan.findOne({ slug: "free", isActive: true });
    }

    const tenant = await Tenant.create({
        name: tenantName.trim(),
        slug: buildSlug(tenantName),
        businessType,
        billingEmail: normalizedEmail,
        phone: ownerPhone,
        gstin,
        stateCode,
        planId: plan?._id || null,
        createdByPlatformUserId: platformUser._id
    });

    const owner = await User.create({
        tenantId: tenant._id,
        name: ownerName.trim(),
        email: normalizedEmail,
        phone: ownerPhone,
        passwordHash: ownerPassword,
        role: "owner",
        status: "active",
        emailVerified: true
    });

    tenant.ownerUserId = owner._id;
    await tenant.save();

    const defaultProperty = await Property.create({
        tenantId: tenant._id,
        name: `${tenant.name} Main Property`,
        type: businessType === "camp" ? "camp" : businessType === "hotel" ? "hotel" : "restaurant_hub",
        gstin,
        createdBy: owner._id
    });

    const defaultOutlet = await Outlet.create({
        tenantId: tenant._id,
        propertyId: defaultProperty._id,
        name: "Main Outlet",
        outletType: businessType === "hotel" ? "front_desk" : "restaurant",
        createdBy: owner._id
    });

    owner.propertyId = defaultProperty._id;
    owner.outletId = defaultOutlet._id;
    await owner.save();

    let subscription = null;
    if (plan) {
        const now = new Date();
        const periodEnd = new Date(now);
        const isFreeTrial = plan.slug === "free" && !planId;
        if (isFreeTrial) periodEnd.setDate(periodEnd.getDate() + 14);
        else if (billingCycle === "yearly") periodEnd.setFullYear(periodEnd.getFullYear() + 1);
        else periodEnd.setMonth(periodEnd.getMonth() + 1);

        const amount = billingCycle === "yearly" ? plan.priceYearly : plan.priceMonthly;

        subscription = await Subscription.create({
            tenantId: tenant._id,
            planId: plan._id,
            status: isFreeTrial ? "trialing" : "active",
            billingCycle,
            amount,
            trialEndsAt: isFreeTrial ? periodEnd : null,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd
        });

        if (amount > 0) {
            await PlatformBilling.create({
                tenantId: tenant._id,
                planId: plan._id,
                invoiceNumber: `PINV-${Date.now()}`,
                amount,
                currency: plan.currency || "INR",
                billingCycle,
                status: "paid",
                paidAt: now
            });
        }
    }

    await recordAudit({
        realm: "platform",
        tenantId: tenant._id,
        actorId: platformUser._id,
        actorRole: platformUser.role,
        action: "TENANT_CREATED",
        resourceType: "Tenant",
        resourceId: tenant._id,
        details: { tenantName: tenant.name, ownerEmail: owner.email },
        ipAddress
    });

    return {
        tenant,
        owner: sanitizeUser(owner),
        defaultProperty,
        defaultOutlet,
        subscription
    };
}

async function updateTenantStatus(tenantId, status, platformUser, ipAddress = "") {
    if (!["active", "inactive", "suspended"].includes(status)) {
        throw new AppError("Status must be active, inactive, or suspended", 400);
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) throw new AppError("Tenant not found", 404);

    tenant.status = status;
    await tenant.save();

    if (tenant.ownerUserId) {
        const ownerUpdate =
            status === "active"
                ? { $set: { status: "active" } }
                : { $set: { status }, $inc: { tokenVersion: 1 } };
        await User.updateOne({ _id: tenant.ownerUserId }, ownerUpdate);
    }

    if (status !== "active") {
        // Auto-logout ALL active user sessions under this tenant immediately
        await User.updateMany({ tenantId: tenant._id }, { $inc: { tokenVersion: 1 } });
        await Session.updateMany(
            { realm: "tenant", tenantId: tenant._id, isRevoked: false },
            { $set: { isRevoked: true, revokedAt: new Date(), revokeReason: `tenant_${status}` } }
        );
        emitForceLogout({
            tenantId: tenant._id,
            reason: `Tenant account ${status} by Platform Admin`
        });
    }

    await Promise.all([
        recordSecurityEvent({
            realm: "platform",
            tenantId: tenant._id,
            userId: platformUser._id,
            email: platformUser.email,
            eventType: "ACCOUNT_STATUS_CHANGED",
            ipAddress,
            metadata: { targetTenantId: tenant._id, newStatus: status }
        }),
        recordAudit({
            realm: "platform",
            tenantId: tenant._id,
            actorId: platformUser._id,
            actorRole: platformUser.role,
            action: status === "active" ? "TENANT_ACTIVATED" : "TENANT_DEACTIVATED",
            resourceType: "Tenant",
            resourceId: tenant._id,
            details: { status },
            ipAddress
        })
    ]);

    return tenant;
}

async function getTenantSummary(tenantId) {
    const tenant = await Tenant.findById(tenantId)
        .populate("ownerUserId", "name email phone status lastLogin")
        .populate("planId");
    if (!tenant) throw new AppError("Tenant not found", 404);

    const [usersCount, propertiesCount, outletsCount, activeSubscription] = await Promise.all([
        User.countDocuments({ tenantId }),
        Property.countDocuments({ tenantId }),
        Outlet.countDocuments({ tenantId }),
        Subscription.findOne({ tenantId, status: { $in: ["active", "trialing"] } })
            .populate("planId")
            .sort({ createdAt: -1 })
    ]);

    return { tenant, usersCount, propertiesCount, outletsCount, activeSubscription };
}

/**
 * Consent-gated tenant diagnostics view for Platform Support.
 * Caller must pass requireTenantConsent middleware first.
 */
async function getConsentedTenantDiagnostics(scopedTenantId) {
    const [tenant, recentUsers, recentOrdersCount, recentAudit] = await Promise.all([
        Tenant.findById(scopedTenantId).select("name slug status businessType createdAt"),
        User.find({ tenantId: scopedTenantId }).select("name role status lastLogin").limit(20),
        Order.countDocuments({ tenantId: scopedTenantId }),
        AuditEvent.find({ tenantId: scopedTenantId }).sort({ createdAt: -1 }).limit(20)
    ]);

    return { tenant, recentUsers, recentOrdersCount, recentAudit };
}

async function getPlatformOverview() {
    const [totalTenants, activeTenants, totalTenantUsers, activeSubscriptions, billingAgg] =
        await Promise.all([
            Tenant.countDocuments(),
            Tenant.countDocuments({ status: "active" }),
            User.countDocuments(),
            Subscription.countDocuments({ status: { $in: ["active", "trialing"] } }),
            PlatformBilling.aggregate([
                { $match: { status: "paid" } },
                { $group: { _id: null, totalRevenue: { $sum: "$amount" } } }
            ])
        ]);

    return {
        totalTenants,
        activeTenants,
        inactiveTenants: totalTenants - activeTenants,
        totalTenantUsers,
        activeSubscriptions,
        totalPlatformRevenue: billingAgg[0]?.totalRevenue || 0
    };
}

async function listBillingRecords(query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = {};
    if (query.tenantId) filter.tenantId = query.tenantId;
    if (query.status) filter.status = query.status;

    const [invoices, total] = await Promise.all([
        PlatformBilling.find(filter)
            .populate("tenantId", "name slug billingEmail")
            .populate("planId", "name slug")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
        PlatformBilling.countDocuments(filter)
    ]);

    return { invoices, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
}

async function upsertFeatureFlag(payload) {
    const { key, enabled, description = "", tenantId = null, planSlugs = [] } = payload || {};
    if (!key?.trim()) throw new AppError("Feature flag key is required", 400);

    return FeatureFlag.findOneAndUpdate(
        { key: key.trim().toLowerCase(), tenantId: tenantId || null },
        {
            $set: {
                enabled: Boolean(enabled),
                description,
                planSlugs
            }
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
}

async function listFeatureFlags(query = {}) {
    const filter = {};
    if (query.tenantId) filter.tenantId = query.tenantId;
    return FeatureFlag.find(filter).sort({ key: 1 });
}

module.exports = {
    listTenants,
    createTenantWithOwner,
    updateTenantStatus,
    getTenantSummary,
    getConsentedTenantDiagnostics,
    getPlatformOverview,
    listBillingRecords,
    upsertFeatureFlag,
    listFeatureFlags
};
