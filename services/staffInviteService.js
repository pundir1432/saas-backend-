const StaffInvite = require("../models/StaffInvite");
const User = require("../models/User");
const Role = require("../models/Role");
const RoleAssignment = require("../models/RoleAssignment");
const PermissionLimit = require("../models/PermissionLimit");
const Outlet = require("../models/Outlet");
const AppError = require("../utils/AppError");
const env = require("../config/env");
const { generateOtp, hashToken, parsePagination } = require("../utils/helpers");
const { recordAudit } = require("./auditService");
const { sanitizeUser } = require("./tenantAuthService");

async function createInvite(tenantId, payload, invitedBy, ipAddress = "") {
    const { name, phone, email = "", role = "cashier", propertyId = null, outletId = null, limits = {} } =
        payload || {};

    if (!name?.trim() || !phone?.trim() || !role?.trim()) {
        throw new AppError("name, phone, and role are required", 400);
    }

    if (outletId) {
        const outlet = await Outlet.findOne({ _id: outletId, tenantId });
        if (!outlet) throw new AppError("Outlet not found for this tenant", 404);
    }

    const rawOtp = generateOtp(6);
    const otpExpiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const invite = await StaffInvite.create({
        tenantId,
        propertyId: propertyId || null,
        outletId: outletId || null,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim().toLowerCase(),
        role: role.trim().toLowerCase(),
        limits,
        otpHash: hashToken(rawOtp),
        otpExpiresAt,
        invitedBy
    });

    await recordAudit({
        realm: "tenant",
        tenantId,
        propertyId,
        outletId,
        actorId: invitedBy,
        action: "STAFF_INVITE_CREATED",
        resourceType: "StaffInvite",
        resourceId: invite._id,
        details: { phone: invite.phone, role: invite.role },
        ipAddress
    });

    return {
        invite: {
            _id: invite._id,
            name: invite.name,
            phone: invite.phone,
            email: invite.email,
            role: invite.role,
            outletId: invite.outletId,
            limits: invite.limits,
            status: invite.status,
            otpExpiresAt: invite.otpExpiresAt
        },
        ...(env.nodeEnv !== "production" ? { otp: rawOtp } : {})
    };
}

async function verifyInviteOtp({ inviteId, phone, otp, password }, ipAddress = "") {
    if ((!inviteId && !phone) || !otp || !password || password.length < 6) {
        throw new AppError("inviteId (or phone), otp, and password (min 6 chars) are required", 400);
    }

    const filter = inviteId
        ? { _id: inviteId, status: "pending" }
        : { phone: phone.trim(), status: "pending" };

    const invite = await StaffInvite.findOne(filter).select("+otpHash").sort({ createdAt: -1 });
    if (!invite) {
        throw new AppError("Pending staff invite not found", 404);
    }

    if (invite.otpExpiresAt <= new Date()) {
        invite.status = "expired";
        await invite.save();
        throw new AppError("OTP expired. Request a new invite.", 400);
    }

    if (hashToken(otp) !== invite.otpHash) {
        throw new AppError("Invalid OTP", 400);
    }

    const user = await User.create({
        tenantId: invite.tenantId,
        propertyId: invite.propertyId,
        outletId: invite.outletId,
        name: invite.name,
        phone: invite.phone,
        ...(invite.email ? { email: invite.email } : {}),
        passwordHash: password,
        role: invite.role,
        status: "active",
        createdBy: invite.invitedBy
    });

    const roleDoc = await Role.findOne({
        key: invite.role,
        $or: [{ tenantId: invite.tenantId }, { tenantId: null }]
    }).sort({ tenantId: -1 });

    if (roleDoc) {
        await RoleAssignment.create({
            tenantId: invite.tenantId,
            userId: user._id,
            roleId: roleDoc._id,
            scopeType: invite.outletId ? "outlet" : invite.propertyId ? "property" : "tenant",
            propertyId: invite.propertyId,
            outletId: invite.outletId,
            assignedBy: invite.invitedBy
        });
    }

    await PermissionLimit.create({
        tenantId: invite.tenantId,
        userId: user._id,
        roleKey: invite.role,
        outletId: invite.outletId,
        ...invite.limits,
        createdBy: invite.invitedBy
    });

    invite.status = "verified";
    invite.createdUserId = user._id;
    await invite.save();

    await recordAudit({
        realm: "tenant",
        tenantId: invite.tenantId,
        propertyId: invite.propertyId,
        outletId: invite.outletId,
        actorId: user._id,
        actorRole: user.role,
        action: "STAFF_INVITE_VERIFIED_USER_CREATED",
        resourceType: "User",
        resourceId: user._id,
        details: { phone: user.phone, role: user.role },
        ipAddress
    });

    return {
        user: sanitizeUser(user),
        inviteId: invite._id
    };
}

async function listInvites(tenantId, query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { tenantId };
    if (query.status) filter.status = query.status;

    const [invites, total] = await Promise.all([
        StaffInvite.find(filter)
            .populate("outletId", "name code")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
        StaffInvite.countDocuments(filter)
    ]);

    return { invites, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
}

module.exports = {
    createInvite,
    verifyInviteOtp,
    listInvites
};
