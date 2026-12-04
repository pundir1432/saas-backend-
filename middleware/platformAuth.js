const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const env = require("../config/env");
const PlatformUser = require("../models/PlatformUser");
const Session = require("../models/Session");
const ConsentGrant = require("../models/ConsentGrant");
const SecurityEvent = require("../models/SecurityEvent");
const AuditEvent = require("../models/AuditEvent");
const AppError = require("../utils/AppError");

const requirePlatformAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization || "";
        if (!authHeader.startsWith("Bearer ")) {
            throw new AppError("Platform authentication required", 401, {
                code: "PLATFORM_AUTH_REQUIRED",
                forceLogout: true
            });
        }

        const token = authHeader.slice(7).trim();
        const decoded = jwt.verify(token, env.platformJwtSecret);

        if (decoded.realm !== "platform") {
            throw new AppError("Invalid authentication realm", 401, {
                code: "INVALID_REALM",
                forceLogout: true
            });
        }

        const platformUser = await PlatformUser.findById(decoded.userId);
        if (!platformUser) {
            throw new AppError("Platform user not found", 401, {
                code: "PLATFORM_USER_NOT_FOUND",
                forceLogout: true
            });
        }

        if ((decoded.tokenVersion ?? 0) !== (platformUser.tokenVersion ?? 0)) {
            throw new AppError("Platform session invalidated", 401, {
                code: "SESSION_INVALIDATED",
                forceLogout: true
            });
        }

        if (platformUser.status !== "active") {
            throw new AppError(`Platform account is ${platformUser.status}`, 401, {
                code: "PLATFORM_ACCOUNT_INACTIVE",
                forceLogout: true
            });
        }

        if (decoded.sessionId) {
            const session = await Session.findOne({
                _id: decoded.sessionId,
                realm: "platform",
                userId: platformUser._id,
                isRevoked: false,
                expiresAt: { $gt: new Date() }
            });
            if (!session) {
                throw new AppError("Platform session expired or revoked", 401, {
                    code: "SESSION_REVOKED",
                    forceLogout: true
                });
            }
            req.platformSession = session;
        }

        req.platformUser = platformUser;
        next();
    } catch (error) {
        next(error);
    }
};

const authorizePlatformRoles = (...allowedRoles) => {
    return (req, res, next) => {
        try {
            if (!req.platformUser || !allowedRoles.includes(req.platformUser.role)) {
                throw new AppError("Forbidden: insufficient platform role", 403);
            }
            next();
        } catch (error) {
            next(error);
        }
    };
};

/**
 * Platform staff cannot access tenant business data without:
 * 1) An active, unexpired ConsentGrant from the tenant for the requested scope, OR
 * 2) Explicit break-glass emergency access by platform_owner / security_compliance (fully audited).
 */
const requireTenantConsent = (requiredScope = "read:diagnostics") => {
    return async (req, res, next) => {
        try {
            const tenantId = req.params.tenantId || req.query.tenantId;
            if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
                throw new AppError("Valid tenantId is required", 400);
            }

            const now = new Date();
            const grant = await ConsentGrant.findOne({
                tenantId,
                platformUserId: req.platformUser._id,
                status: "active",
                expiresAt: { $gt: now },
                scopes: requiredScope
            });

            if (grant) {
                req.consentGrant = grant;
                req.scopedTenantId = new mongoose.Types.ObjectId(tenantId);

                await AuditEvent.create({
                    realm: "platform",
                    tenantId: req.scopedTenantId,
                    actorId: req.platformUser._id,
                    actorRole: req.platformUser.role,
                    action: "SUPPORT_CONSENT_ACCESS",
                    resourceType: "Tenant",
                    resourceId: String(tenantId),
                    consentGrantId: grant._id,
                    details: { scope: requiredScope, path: req.originalUrl },
                    ipAddress: req.ip
                });

                return next();
            }

            const isBreakGlass = req.headers["x-break-glass"] === "true";
            const breakGlassReason = String(req.headers["x-break-glass-reason"] || "").trim();

            if (
                isBreakGlass &&
                ["platform_owner", "security_compliance"].includes(req.platformUser.role)
            ) {
                if (!breakGlassReason) {
                    throw new AppError("x-break-glass-reason header is required", 400);
                }

                req.scopedTenantId = new mongoose.Types.ObjectId(tenantId);

                await Promise.all([
                    SecurityEvent.create({
                        realm: "platform",
                        tenantId: req.scopedTenantId,
                        userId: req.platformUser._id,
                        email: req.platformUser.email,
                        eventType: "BREAK_GLASS_ACCESS",
                        ipAddress: req.ip,
                        metadata: { scope: requiredScope, reason: breakGlassReason, path: req.originalUrl }
                    }),
                    AuditEvent.create({
                        realm: "platform",
                        tenantId: req.scopedTenantId,
                        actorId: req.platformUser._id,
                        actorRole: req.platformUser.role,
                        action: "BREAK_GLASS_TENANT_ACCESS",
                        resourceType: "Tenant",
                        resourceId: String(tenantId),
                        details: { scope: requiredScope, reason: breakGlassReason },
                        ipAddress: req.ip
                    })
                ]);

                return next();
            }

            throw new AppError(
                `Tenant consent required for scope '${requiredScope}'. Ask tenant owner to issue a ConsentGrant.`,
                403,
                { code: "CONSENT_REQUIRED" }
            );
        } catch (error) {
            next(error);
        }
    };
};

module.exports = {
    requirePlatformAuth,
    authorizePlatformRoles,
    requireTenantConsent
};
