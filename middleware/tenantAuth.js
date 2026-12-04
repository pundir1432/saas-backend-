const jwt = require("jsonwebtoken");
const env = require("../config/env");
const User = require("../models/User");
const Tenant = require("../models/Tenant");
const Session = require("../models/Session");
const Role = require("../models/Role");
const RoleAssignment = require("../models/RoleAssignment");
const AppError = require("../utils/AppError");

const requireTenantAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization || "";
        if (!authHeader.startsWith("Bearer ")) {
            throw new AppError("Authentication required", 401, {
                code: "AUTH_REQUIRED",
                forceLogout: true
            });
        }

        const token = authHeader.slice(7).trim();
        const decoded = jwt.verify(token, env.jwtSecret);

        if (decoded.realm !== "tenant") {
            throw new AppError("Invalid authentication realm for tenant API", 401, {
                code: "INVALID_REALM",
                forceLogout: true
            });
        }

        const user = await User.findById(decoded.userId);
        if (!user) {
            throw new AppError("User no longer exists", 401, {
                code: "USER_NOT_FOUND",
                forceLogout: true
            });
        }

        if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
            throw new AppError("Session expired. Please login again.", 401, {
                code: "SESSION_INVALIDATED",
                forceLogout: true
            });
        }

        if (user.status !== "active") {
            throw new AppError(`Account is ${user.status}. Please contact administrator.`, 401, {
                code: "ACCOUNT_DEACTIVATED",
                forceLogout: true
            });
        }

        // Derive tenant strictly from database user record, never from request body/query
        const tenant = await Tenant.findById(user.tenantId);
        if (!tenant || tenant.status !== "active") {
            throw new AppError("Tenant organization is deactivated by Platform Admin", 401, {
                code: "TENANT_DEACTIVATED",
                forceLogout: true
            });
        }

        // If the tenant owner is deactivated, lock out all staff sessions under that tenant
        if (tenant.ownerUserId && String(tenant.ownerUserId) !== String(user._id)) {
            const ownerUser = await User.findById(tenant.ownerUserId).select("status");
            if (!ownerUser || ownerUser.status !== "active") {
                throw new AppError("Tenant owner account is deactivated", 401, {
                    code: "OWNER_DEACTIVATED",
                    forceLogout: true
                });
            }
        }

        if (decoded.sessionId) {
            const session = await Session.findOne({
                _id: decoded.sessionId,
                realm: "tenant",
                userId: user._id,
                tenantId: tenant._id,
                isRevoked: false,
                expiresAt: { $gt: new Date() }
            });
            if (!session) {
                throw new AppError("Session expired or revoked", 401, {
                    code: "SESSION_REVOKED",
                    forceLogout: true
                });
            }
            req.session = session;
        }

        req.user = user;
        req.tenant = tenant;
        req.tenantId = tenant._id;
        req.sessionId = decoded.sessionId || null;
        next();
    } catch (error) {
        next(error);
    }
};

const authorizeTenantRoles = (...allowedRoles) => {
    return (req, res, next) => {
        try {
            if (!req.user) {
                throw new AppError("Authentication required", 401);
            }
            if (req.user.role === "owner" || allowedRoles.includes(req.user.role)) {
                return next();
            }
            throw new AppError("Forbidden: insufficient role permissions", 403);
        } catch (error) {
            next(error);
        }
    };
};

const authorizeTenantPermissions = (...requiredPermissions) => {
    return async (req, res, next) => {
        try {
            if (!req.user) {
                throw new AppError("Authentication required", 401);
            }
            if (req.user.role === "owner") {
                return next();
            }

            const [baseRole, assignments] = await Promise.all([
                Role.findOne({
                    key: req.user.role,
                    $or: [{ tenantId: req.tenantId }, { tenantId: null }]
                }).sort({ tenantId: -1 }),
                RoleAssignment.find({
                    tenantId: req.tenantId,
                    userId: req.user._id
                }).populate("roleId")
            ]);

            const granted = new Set(baseRole?.permissions || []);
            for (const assignment of assignments) {
                for (const p of assignment.roleId?.permissions || []) {
                    granted.add(p);
                }
            }

            if (granted.has("*")) return next();

            const hasAll = requiredPermissions.every((perm) => granted.has(perm));
            if (!hasAll) {
                throw new AppError("Forbidden: missing required permission", 403);
            }
            next();
        } catch (error) {
            next(error);
        }
    };
};

module.exports = {
    requireTenantAuth,
    authorizeTenantRoles,
    authorizeTenantPermissions
};
