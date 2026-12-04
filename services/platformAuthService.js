const jwt = require("jsonwebtoken");
const env = require("../config/env");
const PlatformUser = require("../models/PlatformUser");
const Session = require("../models/Session");
const AppError = require("../utils/AppError");
const { hashToken, generateRandomToken } = require("../utils/helpers");
const { recordSecurityEvent } = require("./auditService");

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

function sanitizePlatformUser(doc) {
    const obj = doc.toObject ? doc.toObject() : { ...doc };
    delete obj.passwordHash;
    delete obj.mfaSecret;
    return obj;
}

function signPlatformAccessToken(platformUser, sessionId) {
    return jwt.sign(
        {
            realm: "platform",
            userId: platformUser._id,
            role: platformUser.role,
            sessionId,
            tokenVersion: platformUser.tokenVersion || 0
        },
        env.platformJwtSecret,
        { expiresIn: env.jwtAccessExpiresIn }
    );
}

async function createPlatformSession(platformUser, ipAddress = "", userAgent = "") {
    const rawRefreshToken = generateRandomToken(40);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const session = await Session.create({
        realm: "platform",
        userId: platformUser._id,
        refreshTokenHash: hashToken(rawRefreshToken),
        ipAddress,
        userAgent,
        expiresAt
    });

    const accessToken = signPlatformAccessToken(platformUser, session._id);
    return { accessToken, refreshToken: rawRefreshToken, sessionId: session._id };
}

async function loginPlatformUser({ email, password }, ipAddress = "", userAgent = "") {
    if (!email?.trim() || !password) {
        throw new AppError("Email and password are required", 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await PlatformUser.findOne({ email: normalizedEmail }).select("+passwordHash");
    if (!user) {
        await recordSecurityEvent({
            realm: "platform",
            email: normalizedEmail,
            eventType: "LOGIN_FAILED",
            ipAddress,
            userAgent,
            metadata: { reason: "unknown_email" }
        });
        throw new AppError("Invalid email or password", 401);
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
        throw new AppError("Platform account is temporarily locked due to failed logins", 423);
    }

    const valid = await user.comparePassword(password);
    if (!valid) {
        user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
        if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
            user.lockUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
            await recordSecurityEvent({
                realm: "platform",
                userId: user._id,
                email: user.email,
                eventType: "ACCOUNT_LOCKED",
                ipAddress,
                userAgent
            });
        } else {
            await recordSecurityEvent({
                realm: "platform",
                userId: user._id,
                email: user.email,
                eventType: "LOGIN_FAILED",
                ipAddress,
                userAgent
            });
        }
        await user.save();
        throw new AppError("Invalid email or password", 401);
    }

    if (user.status !== "active") {
        throw new AppError(`Platform account is ${user.status}`, 403);
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastLogin = new Date();
    await user.save();

    const tokens = await createPlatformSession(user, ipAddress, userAgent);

    await recordSecurityEvent({
        realm: "platform",
        userId: user._id,
        email: user.email,
        eventType: "LOGIN_SUCCESS",
        ipAddress,
        userAgent
    });

    return {
        ...tokens,
        user: sanitizePlatformUser(user)
    };
}

async function refreshPlatformToken(rawRefreshToken, ipAddress = "", userAgent = "") {
    if (!rawRefreshToken) {
        throw new AppError("refreshToken is required", 400);
    }

    const tokenHash = hashToken(rawRefreshToken);
    const session = await Session.findOne({
        realm: "platform",
        refreshTokenHash: tokenHash
    });

    if (!session || session.isRevoked || session.expiresAt <= new Date()) {
        throw new AppError("Invalid or expired refresh token", 401, { forceLogout: true });
    }

    const user = await PlatformUser.findById(session.userId);
    if (!user || user.status !== "active") {
        throw new AppError("Platform user inactive", 401, { forceLogout: true });
    }

    const nextRefreshToken = generateRandomToken(40);
    session.refreshTokenHash = hashToken(nextRefreshToken);
    session.lastActivityAt = new Date();
    session.ipAddress = ipAddress;
    session.userAgent = userAgent;
    await session.save();

    const accessToken = signPlatformAccessToken(user, session._id);
    return { accessToken, refreshToken: nextRefreshToken };
}

async function logoutPlatformSession(sessionId, user, ipAddress = "") {
    if (sessionId) {
        await Session.findOneAndUpdate(
            { _id: sessionId, realm: "platform", userId: user._id },
            { $set: { isRevoked: true, revokedAt: new Date(), revokeReason: "user_logout" } }
        );
    }
    await recordSecurityEvent({
        realm: "platform",
        userId: user._id,
        email: user.email,
        eventType: "LOGOUT",
        ipAddress
    });
}

async function changePlatformPassword(userId, currentPassword, newPassword, ipAddress = "") {
    if (!currentPassword || !newPassword || newPassword.length < 6) {
        throw new AppError("Current password and new password (min 6 chars) are required", 400);
    }

    const user = await PlatformUser.findById(userId).select("+passwordHash");
    if (!user) throw new AppError("Platform user not found", 404);

    const valid = await user.comparePassword(currentPassword);
    if (!valid) throw new AppError("Current password is incorrect", 400);

    user.passwordHash = newPassword;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    await Session.updateMany(
        { realm: "platform", userId: user._id, isRevoked: false },
        { $set: { isRevoked: true, revokedAt: new Date(), revokeReason: "password_changed" } }
    );

    await recordSecurityEvent({
        realm: "platform",
        userId: user._id,
        email: user.email,
        eventType: "PASSWORD_CHANGED",
        ipAddress
    });
}

module.exports = {
    loginPlatformUser,
    refreshPlatformToken,
    logoutPlatformSession,
    changePlatformPassword,
    sanitizePlatformUser
};
