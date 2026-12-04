const Organization = require("../models/Organization");
const AppError = require("../utils/AppError");
const { parsePagination, buildSlug } = require("../utils/helpers");
const { recordActivity } = require("./activityLogService");

async function getAllOrganizations(scopeFilter, query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { ...scopeFilter };

    if (query.search && query.search.trim()) {
        const keyword = query.search.trim();
        filter.$or = [
            { name: { $regex: keyword, $options: "i" } },
            { slug: { $regex: keyword, $options: "i" } }
        ];
    }

    if (query.status && query.status.trim()) {
        filter.status = query.status.trim().toLowerCase();
    }

    const [organizations, total] = await Promise.all([
        Organization.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        Organization.countDocuments(filter)
    ]);

    return {
        organizations,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
    };
}

async function getOrganizationById(id, scopeFilter) {
    const organization = await Organization.findOne({ _id: id, ...scopeFilter });
    if (!organization) {
        throw new AppError("Organization not found", 404);
    }
    return organization;
}

async function createOrganization(payload, ownerId, actorId, ipAddress = "") {
    if (!payload.name?.trim()) {
        throw new AppError("Organization name is required", 400);
    }

    const organization = await Organization.create({
        name: payload.name.trim(),
        slug: buildSlug(payload.name),
        ownerId,
        industry: payload.industry?.trim() || "",
        settings: payload.settings || {}
    });

    await recordActivity({
        ownerId,
        organizationId: organization._id,
        actorId,
        action: "ORG_CREATED",
        resourceType: "Organization",
        resourceId: organization._id,
        details: { name: organization.name },
        ipAddress
    });

    return organization;
}

async function updateOrganization(id, payload, scopeFilter, actorId, ipAddress = "") {
    const organization = await Organization.findOne({ _id: id, ...scopeFilter });
    if (!organization) {
        throw new AppError("Organization not found", 404);
    }

    if (payload.name?.trim()) organization.name = payload.name.trim();
    if (payload.industry !== undefined) organization.industry = String(payload.industry).trim();
    if (payload.status && ["active", "suspended"].includes(payload.status)) {
        organization.status = payload.status;
    }
    if (payload.settings && typeof payload.settings === "object") {
        organization.settings = {
            ...organization.settings.toObject(),
            ...payload.settings
        };
    }

    await organization.save();

    await recordActivity({
        ownerId: organization.ownerId,
        organizationId: organization._id,
        actorId,
        action: "ORG_UPDATED",
        resourceType: "Organization",
        resourceId: organization._id,
        details: { name: organization.name, status: organization.status },
        ipAddress
    });

    return organization;
}

async function deleteOrganization(id, scopeFilter, actorId, ipAddress = "") {
    const organization = await Organization.findOne({ _id: id, ...scopeFilter });
    if (!organization) {
        throw new AppError("Organization not found", 404);
    }

    const ownerOrgCount = await Organization.countDocuments({ ownerId: organization.ownerId });
    if (ownerOrgCount <= 1) {
        throw new AppError("Cannot delete your only workspace", 400);
    }

    await Organization.deleteOne({ _id: organization._id });

    await recordActivity({
        ownerId: organization.ownerId,
        organizationId: organization._id,
        actorId,
        action: "ORG_DELETED",
        resourceType: "Organization",
        resourceId: organization._id,
        details: { name: organization.name },
        ipAddress
    });

    return organization;
}

module.exports = {
    getAllOrganizations,
    getOrganizationById,
    createOrganization,
    updateOrganization,
    deleteOrganization
};
