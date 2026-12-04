const jwt = require("jsonwebtoken");
const env = require("../config/env");
const User = require("../models/User");
const Tenant = require("../models/Tenant");
const Session = require("../models/Session");
const Subscription = require("../models/Subscription");
const AppError = require("../utils/AppError");
const { hashToken, generateRandomToken } = require("../utils/helpers");
const { recordSecurityEvent, recordAudit } = require("./auditService");

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

function sanitizeUser(doc) {
    const obj = doc.toObject ? doc.toObject() : { ...doc };
    delete obj.passwordHash;
    delete obj.mfaSecret;
    delete obj.emailVerificationTokenHash;
    delete obj.passwordResetTokenHash;
    delete obj.passwordResetExpiresAt;
    return obj;
}

function signTenantAccessToken(user, sessionId) {
    return jwt.sign(
        {
            realm: "tenant",
            userId: user._id,
            tenantId: user.tenantId,
            role: user.role,
            sessionId,
            tokenVersion: user.tokenVersion || 0
        },
        env.jwtSecret,
        { expiresIn: env.jwtAccessExpiresIn }
    );
}

async function createTenantSession(user, { deviceId = null, ipAddress = "", userAgent = "" } = {}) {
    const rawRefreshToken = generateRandomToken(40);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const session = await Session.create({
        realm: "tenant",
        userId: user._id,
        tenantId: user.tenantId,
        refreshTokenHash: hashToken(rawRefreshToken),
        deviceId,
        ipAddress,
        userAgent,
        expiresAt
    });

    const accessToken = signTenantAccessToken(user, session._id);
    return {
        accessToken,
        token: accessToken, // alias for frontends reading data.token
        refreshToken: rawRefreshToken,
        sessionId: session._id
    };
}

async function loginTenantUser({ email, phone, password, deviceId }, ipAddress = "", userAgent = "") {
    if ((!email?.trim() && !phone?.trim()) || !password) {
        throw new AppError("Email (or phone) and password are required", 400);
    }

    const query = email?.trim()
        ? { email: email.trim().toLowerCase() }
        : { phone: phone.trim() };

    const user = await User.findOne(query).select("+passwordHash");
    if (!user) {
        await recordSecurityEvent({
            realm: "tenant",
            email: email || phone || "",
            eventType: "LOGIN_FAILED",
            ipAddress,
            userAgent,
            metadata: { reason: "user_not_found" }
        });
        throw new AppError("Invalid credentials", 401);
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
        throw new AppError("Account temporarily locked due to repeated failed logins", 423, {
            code: "ACCOUNT_LOCKED"
        });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
        user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
        if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
            user.lockUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
            user.status = "locked";
            await recordSecurityEvent({
                realm: "tenant",
                tenantId: user.tenantId,
                userId: user._id,
                email: user.email,
                eventType: "ACCOUNT_LOCKED",
                ipAddress,
                userAgent
            });
        } else {
            await recordSecurityEvent({
                realm: "tenant",
                tenantId: user.tenantId,
                userId: user._id,
                email: user.email,
                eventType: "LOGIN_FAILED",
                ipAddress,
                userAgent
            });
        }
        await user.save();
        throw new AppError("Invalid credentials", 401);
    }

    if (user.status === "locked" && (!user.lockUntil || user.lockUntil <= new Date())) {
        user.status = "active";
        user.lockUntil = null;
    }

    if (user.status !== "active") {
        throw new AppError(
            "Your account is deactivated. Please contact administrator.",
            403,
            { code: "ACCOUNT_DEACTIVATED" }
        );
    }

    const tenant = await Tenant.findById(user.tenantId);
    if (!tenant || tenant.status !== "active") {
        throw new AppError(
            "Tenant organization is deactivated by Platform Admin.",
            403,
            { code: "TENANT_DEACTIVATED" }
        );
    }

    if (tenant.ownerUserId && String(tenant.ownerUserId) !== String(user._id)) {
        const ownerUser = await User.findById(tenant.ownerUserId).select("status");
        if (!ownerUser || ownerUser.status !== "active") {
            throw new AppError(
                "Tenant owner account is deactivated by Platform Admin.",
                403,
                { code: "OWNER_DEACTIVATED" }
            );
        }
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastLogin = new Date();
    await user.save();

    const tokens = await createTenantSession(user, { deviceId: deviceId || null, ipAddress, userAgent });

    await Promise.all([
        recordSecurityEvent({
            realm: "tenant",
            tenantId: tenant._id,
            userId: user._id,
            email: user.email,
            eventType: "LOGIN_SUCCESS",
            ipAddress,
            userAgent
        }),
        recordAudit({
            realm: "tenant",
            tenantId: tenant._id,
            actorId: user._id,
            actorRole: user.role,
            action: "TENANT_USER_LOGIN",
            resourceType: "Auth",
            resourceId: user._id,
            ipAddress
        })
    ]);

    return {
        ...tokens,
        user: sanitizeUser(user),
        tenant
    };
}

async function refreshTenantToken(rawRefreshToken, ipAddress = "", userAgent = "") {
    if (!rawRefreshToken) {
        throw new AppError("refreshToken is required", 400);
    }

    const tokenHash = hashToken(rawRefreshToken);
    const session = await Session.findOne({ realm: "tenant", refreshTokenHash: tokenHash });
    if (!session || session.isRevoked || session.expiresAt <= new Date()) {
        throw new AppError("Invalid or expired refresh token", 401, {
            code: "REFRESH_REVOKED",
            forceLogout: true
        });
    }

    const [user, tenant] = await Promise.all([
        User.findById(session.userId),
        Tenant.findById(session.tenantId)
    ]);

    if (!user || user.status !== "active" || !tenant || tenant.status !== "active") {
        session.isRevoked = true;
        session.revokedAt = new Date();
        session.revokeReason = "account_or_tenant_inactive";
        await session.save();
        throw new AppError("Account or tenant deactivated", 401, {
            code: "ACCOUNT_DEACTIVATED",
            forceLogout: true
        });
    }

    const nextRefreshToken = generateRandomToken(40);
    session.refreshTokenHash = hashToken(nextRefreshToken);
    session.lastActivityAt = new Date();
    session.ipAddress = ipAddress;
    session.userAgent = userAgent;
    await session.save();

    await recordSecurityEvent({
        realm: "tenant",
        tenantId: tenant._id,
        userId: user._id,
        email: user.email,
        eventType: "TOKEN_REFRESH",
        ipAddress,
        userAgent
    });

    const accessToken = signTenantAccessToken(user, session._id);
    return { accessToken, token: accessToken, refreshToken: nextRefreshToken };
}

async function logoutSession(sessionId, user, ipAddress = "") {
    if (sessionId) {
        await Session.findOneAndUpdate(
            { _id: sessionId, realm: "tenant", userId: user._id },
            { $set: { isRevoked: true, revokedAt: new Date(), revokeReason: "user_logout" } }
        );
    }
    await recordSecurityEvent({
        realm: "tenant",
        tenantId: user.tenantId,
        userId: user._id,
        email: user.email,
        eventType: "LOGOUT",
        ipAddress
    });
}

async function logoutAllSessions(user, ipAddress = "") {
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    await Session.updateMany(
        { realm: "tenant", userId: user._id, isRevoked: false },
        { $set: { isRevoked: true, revokedAt: new Date(), revokeReason: "logout_all_devices" } }
    );

    await recordSecurityEvent({
        realm: "tenant",
        tenantId: user.tenantId,
        userId: user._id,
        email: user.email,
        eventType: "TOKEN_REVOKED",
        ipAddress,
        metadata: { scope: "all_sessions" }
    });
}

async function changePassword(userId, currentPassword, newPassword, ipAddress = "") {
    if (!currentPassword || !newPassword || newPassword.length < 6) {
        throw new AppError("Current password and new password (min 6 chars) are required", 400);
    }

    const user = await User.findById(userId).select("+passwordHash");
    if (!user) throw new AppError("User not found", 404);

    const valid = await user.comparePassword(currentPassword);
    if (!valid) throw new AppError("Current password is incorrect", 400);

    user.passwordHash = newPassword;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    await Session.updateMany(
        { realm: "tenant", userId: user._id, isRevoked: false },
        { $set: { isRevoked: true, revokedAt: new Date(), revokeReason: "password_changed" } }
    );

    await recordSecurityEvent({
        realm: "tenant",
        tenantId: user.tenantId,
        userId: user._id,
        email: user.email,
        eventType: "PASSWORD_CHANGED",
        ipAddress
    });
}

async function requestPasswordReset(email, ipAddress = "") {
    if (!email?.trim()) throw new AppError("Email is required", 400);

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
        // Avoid user enumeration in production responses
        return { message: "If the email exists, a reset token has been generated." };
    }

    const rawResetToken = generateRandomToken(24);
    user.passwordResetTokenHash = hashToken(rawResetToken);
    user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    await recordSecurityEvent({
        realm: "tenant",
        tenantId: user.tenantId,
        userId: user._id,
        email: user.email,
        eventType: "PASSWORD_RESET_REQUESTED",
        ipAddress
    });

    return {
        message: "If the email exists, a reset token has been generated.",
        ...(env.nodeEnv !== "production" ? { resetToken: rawResetToken } : {})
    };
}

async function resetPassword(token, newPassword, ipAddress = "") {
    if (!token || !newPassword || newPassword.length < 6) {
        throw new AppError("Valid token and new password (min 6 chars) are required", 400);
    }

    const user = await User.findOne({
        passwordResetTokenHash: hashToken(token),
        passwordResetExpiresAt: { $gt: new Date() }
    }).select("+passwordResetTokenHash +passwordResetExpiresAt");

    if (!user) {
        throw new AppError("Invalid or expired password reset token", 400);
    }

    user.passwordHash = newPassword;
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    await Session.updateMany(
        { realm: "tenant", userId: user._id, isRevoked: false },
        { $set: { isRevoked: true, revokedAt: new Date(), revokeReason: "password_reset" } }
    );

    await recordSecurityEvent({
        realm: "tenant",
        tenantId: user.tenantId,
        userId: user._id,
        email: user.email,
        eventType: "PASSWORD_RESET_COMPLETED",
        ipAddress
    });
}

async function verifyEmailToken(token, ipAddress = "") {
    if (!token) throw new AppError("Verification token is required", 400);

    const user = await User.findOne({
        emailVerificationTokenHash: hashToken(token)
    }).select("+emailVerificationTokenHash");

    if (!user) throw new AppError("Invalid verification token", 400);

    user.emailVerified = true;
    user.emailVerificationTokenHash = null;
    await user.save();

    await recordSecurityEvent({
        realm: "tenant",
        tenantId: user.tenantId,
        userId: user._id,
        email: user.email,
        eventType: "EMAIL_VERIFIED",
        ipAddress
    });

    return sanitizeUser(user);
}

async function updateMfaSetting(userId, enabled, ipAddress = "") {
    const user = await User.findById(userId);
    if (!user) throw new AppError("User not found", 404);

    user.mfaEnabled = Boolean(enabled);
    if (user.mfaEnabled) {
        user.mfaSecret = generateRandomToken(16);
    } else {
        user.mfaSecret = null;
    }
    await user.save();

    await recordSecurityEvent({
        realm: "tenant",
        tenantId: user.tenantId,
        userId: user._id,
        email: user.email,
        eventType: "MFA_UPDATED",
        ipAddress,
        metadata: { mfaEnabled: user.mfaEnabled }
    });

    return { mfaEnabled: user.mfaEnabled };
}

async function getCurrentProfile(user, tenant) {
    const subscription = await Subscription.findOne({
        tenantId: tenant._id,
        status: { $in: ["active", "trialing"] }
    })
        .populate("planId")
        .sort({ createdAt: -1 });

    return {
        user: sanitizeUser(user),
        tenant,
        subscription
    };
}

module.exports = {
    sanitizeUser,
    loginTenantUser,
    refreshTenantToken,
    logoutSession,
    logoutAllSessions,
    changePassword,
    requestPasswordReset,
    resetPassword,
    verifyEmailToken,
    updateMfaSetting,
    getCurrentProfile
};
