const jwt = require("jsonwebtoken");
const env = require("../config/env");
const User = require("../models/User");
const Organization = require("../models/Organization");
const Subscription = require("../models/Subscription");
const AppError = require("../utils/AppError");
const { recordActivity } = require("./activityLogService");

function signToken(user) {
    return jwt.sign(
        {
            userId: user._id,
            role: user.role,
            ownerId: user.ownerId || user._id,
            tokenVersion: user.tokenVersion || 0
        },
        env.jwtSecret,
        { expiresIn: env.jwtExpiresIn }
    );
}

function sanitizeUser(userDoc) {
    const obj = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
    delete obj.password;
    return obj;
}

async function loginUser({ email, password }, ipAddress = "") {
    if (!email?.trim() || !password) {
        throw new AppError("Email and password are required", 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select("+password");
    if (!user) {
        throw new AppError("Invalid email or password", 401);
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
        throw new AppError("Invalid email or password", 401);
    }

    if (user.status !== "active") {
        throw new AppError(
            "Your account is deactivated by Super Admin. Please contact administrator.",
            403,
            { code: "ACCOUNT_DEACTIVATED" }
        );
    }

    if (user.role !== "super_admin" && user.role !== "owner") {
        const owner = user.ownerId ? await User.findById(user.ownerId).select("status") : null;
        if (!owner || owner.status !== "active") {
            throw new AppError(
                "Workspace owner account is deactivated by Super Admin.",
                403,
                { code: "OWNER_DEACTIVATED" }
            );
        }
    }

    user.lastLoginAt = new Date();
    await user.save();

    const organization = user.organizationId
        ? await Organization.findById(user.organizationId)
        : null;

    if (user.ownerId) {
        await recordActivity({
            ownerId: user.ownerId,
            organizationId: user.organizationId,
            actorId: user._id,
            action: "USER_LOGIN",
            resourceType: "Auth",
            resourceId: user._id,
            details: { email: user.email, role: user.role },
            ipAddress
        });
    }

    return {
        token: signToken(user),
        user: sanitizeUser(user),
        organization
    };
}

async function getCurrentProfile(user) {
    const ownerId = user.role === "owner" ? user._id : user.ownerId;
    const [organization, subscription] = await Promise.all([
        user.organizationId ? Organization.findById(user.organizationId) : null,
        ownerId
            ? Subscription.findOne({ ownerId, status: { $in: ["active", "trialing"] } })
                  .populate("planId")
                  .sort({ createdAt: -1 })
            : null
    ]);

    return {
        user: sanitizeUser(user),
        organization,
        subscription
    };
}

module.exports = {
    loginUser,
    getCurrentProfile
};
