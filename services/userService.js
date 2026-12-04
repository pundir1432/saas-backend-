const User = require("../models/User");
const Session = require("../models/Session");
const Property = require("../models/Property");
const Outlet = require("../models/Outlet");
const AppError = require("../utils/AppError");
const { parsePagination } = require("../utils/helpers");
const { recordAudit, recordSecurityEvent } = require("./auditService");
const { sanitizeUser } = require("./tenantAuthService");
const { emitForceLogout } = require("../utils/kitchenEvents");

async function getAllUsers(tenantId, query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { tenantId };

    if (query.search?.trim()) {
        const keyword = query.search.trim();
        filter.$or = [
            { name: { $regex: keyword, $options: "i" } },
            { email: { $regex: keyword, $options: "i" } },
            { phone: { $regex: keyword, $options: "i" } }
        ];
    }
    if (query.role?.trim()) filter.role = query.role.trim().toLowerCase();
    if (query.status?.trim()) filter.status = query.status.trim().toLowerCase();
    if (query.propertyId?.trim()) filter.propertyId = query.propertyId.trim();
    if (query.outletId?.trim()) filter.outletId = query.outletId.trim();

    const [users, total] = await Promise.all([
        User.find(filter)
            .populate("propertyId", "name type")
            .populate("outletId", "name outletType")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
        User.countDocuments(filter)
    ]);

    return { users, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
}

async function getUserById(id, tenantId) {
    const user = await User.findOne({ _id: id, tenantId })
        .populate("propertyId", "name type")
        .populate("outletId", "name outletType");
    if (!user) throw new AppError("User not found", 404);
    return user;
}

async function createUser(tenantId, payload, actor, ipAddress = "") {
    if (payload.email) {
        const existing = await User.findOne({ tenantId, email: payload.email });
        if (existing) throw new AppError("Email already registered in this tenant", 409);
    }

    if (payload.propertyId) {
        const prop = await Property.findOne({ _id: payload.propertyId, tenantId });
        if (!prop) throw new AppError("Property not found in this tenant", 404);
    }
    if (payload.outletId) {
        const outlet = await Outlet.findOne({ _id: payload.outletId, tenantId });
        if (!outlet) throw new AppError("Outlet not found in this tenant", 404);
    }

    const user = await User.create({
        tenantId,
        groupId: payload.groupId || null,
        propertyId: payload.propertyId || actor.propertyId || null,
        outletId: payload.outletId || actor.outletId || null,
        name: payload.name,
        email: payload.email || undefined,
        phone: payload.phone || "",
        passwordHash: payload.password,
        role: payload.role === "owner" ? "outlet_manager" : payload.role,
        userType: payload.userType || "internal",
        status: payload.status || "active",
        language: payload.language || "en",
        createdBy: actor._id
    });

    await recordAudit({
        realm: "tenant",
        tenantId,
        propertyId: user.propertyId,
        outletId: user.outletId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "USER_CREATED",
        resourceType: "User",
        resourceId: user._id,
        details: { role: user.role, email: user.email, phone: user.phone },
        ipAddress
    });

    return sanitizeUser(user);
}

async function updateUser(id, tenantId, payload, actor, ipAddress = "") {
    const user = await User.findOne({ _id: id, tenantId });
    if (!user) throw new AppError("User not found", 404);

    if (payload.email) {
        const duplicate = await User.findOne({ tenantId, email: payload.email, _id: { $ne: id } });
        if (duplicate) throw new AppError("Email already registered in this tenant", 409);
        user.email = payload.email;
    }

    user.name = payload.name;
    if (payload.phone !== undefined) user.phone = payload.phone;
    if (payload.propertyId !== undefined) user.propertyId = payload.propertyId || null;
    if (payload.outletId !== undefined) user.outletId = payload.outletId || null;
    if (user.role !== "owner" && payload.role && payload.role !== "owner") {
        user.role = payload.role;
    }
    if (payload.status && user.role !== "owner") {
        if (payload.status !== "active") {
            user.tokenVersion = (user.tokenVersion || 0) + 1;
            await Session.updateMany(
                { realm: "tenant", tenantId, userId: user._id, isRevoked: false },
                { $set: { isRevoked: true, revokedAt: new Date(), revokeReason: "status_updated" } }
            );
        }
        user.status = payload.status;
    }

    await user.save();

    await recordAudit({
        realm: "tenant",
        tenantId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "USER_UPDATED",
        resourceType: "User",
        resourceId: user._id,
        details: { role: user.role, status: user.status },
        ipAddress
    });

    return sanitizeUser(user);
}

async function updateUserStatus(id, tenantId, status, actor, ipAddress = "") {
    if (!["active", "inactive", "suspended", "locked", "pending"].includes(status)) {
        throw new AppError("Invalid status", 400);
    }
    if (String(actor._id) === String(id) && status !== "active") {
        throw new AppError("You cannot deactivate your own active account", 400);
    }

    const user = await User.findOne({ _id: id, tenantId });
    if (!user) throw new AppError("User not found", 404);
    if (user.role === "owner") {
        throw new AppError("Owner status can only be changed from Platform Admin Console", 403);
    }

    user.status = status;
    if (status !== "active") {
        user.tokenVersion = (user.tokenVersion || 0) + 1;
        await Session.updateMany(
            { realm: "tenant", tenantId, userId: user._id, isRevoked: false },
            { $set: { isRevoked: true, revokedAt: new Date(), revokeReason: `user_${status}` } }
        );
        emitForceLogout({
            tenantId,
            userId: user._id,
            reason: `User account ${status}`
        });
    }
    await user.save();

    await Promise.all([
        recordSecurityEvent({
            realm: "tenant",
            tenantId,
            userId: user._id,
            email: user.email,
            eventType: "ACCOUNT_STATUS_CHANGED",
            ipAddress,
            metadata: { status, changedBy: actor._id }
        }),
        recordAudit({
            realm: "tenant",
            tenantId,
            actorId: actor._id,
            actorRole: actor.role,
            action: "USER_STATUS_UPDATED",
            resourceType: "User",
            resourceId: user._id,
            details: { status },
            ipAddress
        })
    ]);

    return sanitizeUser(user);
}

async function deleteUser(id, tenantId, actor, ipAddress = "") {
    const user = await User.findOne({ _id: id, tenantId });
    if (!user) throw new AppError("User not found", 404);
    if (user.role === "owner") {
        throw new AppError("Cannot delete tenant owner account", 400);
    }

    await Session.updateMany(
        { realm: "tenant", tenantId, userId: user._id, isRevoked: false },
        { $set: { isRevoked: true, revokedAt: new Date(), revokeReason: "user_deleted" } }
    );
    await User.deleteOne({ _id: user._id, tenantId });

    await recordAudit({
        realm: "tenant",
        tenantId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "USER_DELETED",
        resourceType: "User",
        resourceId: user._id,
        ipAddress
    });

    return sanitizeUser(user);
}

module.exports = {
    getAllUsers,
    getUserById,
    createUser,
    updateUser,
    updateUserStatus,
    deleteUser
};
