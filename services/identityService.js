const Group = require("../models/Group");
const Property = require("../models/Property");
const Outlet = require("../models/Outlet");
const Device = require("../models/Device");
const Role = require("../models/Role");
const RoleAssignment = require("../models/RoleAssignment");
const PermissionLimit = require("../models/PermissionLimit");
const ApprovalRule = require("../models/ApprovalRule");
const Session = require("../models/Session");
const ConsentGrant = require("../models/ConsentGrant");
const FeatureFlag = require("../models/FeatureFlag");
const Subscription = require("../models/Subscription");
const PlatformUser = require("../models/PlatformUser");
const AppError = require("../utils/AppError");
const { hashToken, generateRandomToken } = require("../utils/helpers");
const { recordAudit, recordSecurityEvent, getSecurityEvents } = require("./auditService");

async function registerDevice(tenantId, payload, actor, ipAddress = "") {
    const { name, deviceType = "pos", deviceIdentifier, propertyId = null, outletId = null, assignedUserId = null } =
        payload || {};
    if (!name?.trim() || !deviceIdentifier?.trim()) {
        throw new AppError("name and deviceIdentifier are required", 400);
    }

    const existing = await Device.findOne({ tenantId, deviceIdentifier: deviceIdentifier.trim() });
    if (existing) {
        throw new AppError("Device identifier already exists in this tenant", 409);
    }

    const rawSecret = generateRandomToken(24);
    const device = await Device.create({
        tenantId,
        propertyId,
        outletId,
        name: name.trim(),
        deviceType,
        deviceIdentifier: deviceIdentifier.trim(),
        deviceSecretHash: hashToken(rawSecret),
        assignedUserId,
        createdBy: actor._id
    });

    await recordAudit({
        realm: "tenant",
        tenantId,
        propertyId,
        outletId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "DEVICE_REGISTERED",
        resourceType: "Device",
        resourceId: device._id,
        ipAddress
    });

    return { device, deviceSecret: rawSecret };
}

async function listMySessions(userId, tenantId) {
    return Session.find({
        realm: "tenant",
        userId,
        tenantId,
        isRevoked: false,
        expiresAt: { $gt: new Date() }
    }).sort({ lastActivityAt: -1 });
}

async function revokeSessionById(sessionId, userId, tenantId, ipAddress = "") {
    const session = await Session.findOneAndUpdate(
        { _id: sessionId, realm: "tenant", userId, tenantId, isRevoked: false },
        { $set: { isRevoked: true, revokedAt: new Date(), revokeReason: "revoked_by_user" } },
        { returnDocument: "after" }
    );
    if (!session) throw new AppError("Active session not found", 404);

    await recordSecurityEvent({
        realm: "tenant",
        tenantId,
        userId,
        eventType: "TOKEN_REVOKED",
        ipAddress,
        metadata: { sessionId }
    });

    return session;
}

async function createConsentGrant(tenantId, payload, actor, ipAddress = "") {
    const { platformUserId, scopes = ["read:diagnostics", "read:users", "read:orders"], reason, durationMinutes = 60 } =
        payload || {};

    if (!platformUserId || !reason?.trim()) {
        throw new AppError("platformUserId and reason are required", 400);
    }

    const supportUser = await PlatformUser.findById(platformUserId);
    if (!supportUser) throw new AppError("Platform support user not found", 404);

    const safeMinutes = Math.min(24 * 60, Math.max(5, Number(durationMinutes) || 60));
    const expiresAt = new Date(Date.now() + safeMinutes * 60 * 1000);

    const grant = await ConsentGrant.create({
        tenantId,
        grantedByUserId: actor._id,
        platformUserId,
        scopes,
        reason: reason.trim(),
        expiresAt
    });

    await recordAudit({
        realm: "tenant",
        tenantId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "SUPPORT_CONSENT_GRANTED",
        resourceType: "ConsentGrant",
        resourceId: grant._id,
        details: { platformUserId, scopes, expiresAt },
        ipAddress
    });

    return grant;
}

async function revokeConsentGrant(grantId, tenantId, actor, ipAddress = "") {
    const grant = await ConsentGrant.findOneAndUpdate(
        { _id: grantId, tenantId, status: "active" },
        { $set: { status: "revoked", revokedAt: new Date() } },
        { returnDocument: "after" }
    );
    if (!grant) throw new AppError("Active consent grant not found", 404);

    await recordAudit({
        realm: "tenant",
        tenantId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "SUPPORT_CONSENT_REVOKED",
        resourceType: "ConsentGrant",
        resourceId: grant._id,
        ipAddress
    });

    return grant;
}

async function listConsentGrants(tenantId) {
    return ConsentGrant.find({ tenantId })
        .populate("platformUserId", "name email role")
        .sort({ createdAt: -1 });
}

async function getTenantCapabilities(tenantId) {
    const [subscription, tenantFlags, globalFlags] = await Promise.all([
        Subscription.findOne({ tenantId, status: { $in: ["active", "trialing"] } })
            .populate("planId")
            .sort({ createdAt: -1 }),
        FeatureFlag.find({ tenantId }),
        FeatureFlag.find({ tenantId: null })
    ]);

    const flags = {};
    for (const f of globalFlags) flags[f.key] = f.enabled;
    for (const f of tenantFlags) flags[f.key] = f.enabled;

    return {
        plan: subscription?.planId || null,
        subscriptionStatus: subscription?.status || "none",
        allowedModules: subscription?.planId?.modules || [],
        limits: subscription?.planId
            ? {
                  maxProperties: subscription.planId.maxProperties,
                  maxOutlets: subscription.planId.maxOutlets,
                  maxUsers: subscription.planId.maxUsers,
                  maxDevices: subscription.planId.maxDevices
              }
            : null,
        featureFlags: flags
    };
}

async function listRolesForTenant(tenantId) {
    return Role.find({ $or: [{ tenantId }, { tenantId: null }] }).sort({ isSystem: -1, name: 1 });
}

module.exports = {
    Models: { Group, Property, Outlet, Device, Role, RoleAssignment, PermissionLimit, ApprovalRule },
    registerDevice,
    listMySessions,
    revokeSessionById,
    createConsentGrant,
    revokeConsentGrant,
    listConsentGrants,
    getTenantCapabilities,
    listRolesForTenant,
    getLoginHistory: (tenantId, userId, query) =>
        getSecurityEvents({ realm: "tenant", tenantId, userId }, query)
};
