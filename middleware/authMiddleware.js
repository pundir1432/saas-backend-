const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const env = require("../config/env");
const User = require("../models/User");
const AppError = require("../utils/AppError");

const requireAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization || "";
        if (!authHeader.startsWith("Bearer ")) {
            throw new AppError("Authentication required", 401, {
                code: "AUTH_REQUIRED",
                forceLogout: true
            });
        }

        const token = authHeader.slice(7).trim();
        if (!token) {
            throw new AppError("Authentication token missing", 401, {
                code: "AUTH_REQUIRED",
                forceLogout: true
            });
        }

        const decoded = jwt.verify(token, env.jwtSecret);
        const user = await User.findById(decoded.userId);
        if (!user) {
            throw new AppError("User no longer exists", 401, {
                code: "USER_NOT_FOUND",
                forceLogout: true
            });
        }

        // Invalidate existing tokens immediately when deactivated or password/tokenVersion changed
        if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
            throw new AppError("Session expired. Please login again.", 401, {
                code: "SESSION_INVALIDATED",
                forceLogout: true
            });
        }

        if (user.status !== "active") {
            throw new AppError("Your account has been deactivated by Super Admin", 401, {
                code: "ACCOUNT_DEACTIVATED",
                forceLogout: true
            });
        }

        req.user = user;
        req.isSuperAdmin = user.role === "super_admin";
        req.ownerId = user.role === "owner" ? user._id : user.ownerId;

        if (!req.isSuperAdmin && !req.ownerId) {
            throw new AppError("Tenant owner context is missing", 403, {
                code: "TENANT_MISSING",
                forceLogout: true
            });
        }

        // If a team member's owner is deactivated, auto-logout the team member too
        if (!req.isSuperAdmin && user.role !== "owner") {
            const owner = await User.findById(req.ownerId).select("status");
            if (!owner || owner.status !== "active") {
                throw new AppError("Workspace owner account is deactivated by Super Admin", 401, {
                    code: "OWNER_DEACTIVATED",
                    forceLogout: true
                });
            }
        }

        next();
    } catch (error) {
        next(error);
    }
};

const authorizeRoles = (...allowedRoles) => {
    return (req, res, next) => {
        try {
            if (!req.user || !allowedRoles.includes(req.user.role)) {
                throw new AppError("Forbidden: insufficient permissions", 403);
            }
            next();
        } catch (error) {
            next(error);
        }
    };
};

/**
 * Builds a tenant-isolated MongoDB filter.
 * Owners/Admins/Members only ever access records belonging to their own ownerId.
 * Super admins have full access across all owners or can filter by ?ownerId=...
 */
const buildOwnerScope = (req, extraFilter = {}) => {
    if (req.isSuperAdmin) {
        const requestedOwnerId = req.query?.ownerId || req.headers["x-owner-id"];
        if (requestedOwnerId) {
            if (!mongoose.Types.ObjectId.isValid(requestedOwnerId)) {
                throw new AppError("Invalid ownerId filter", 400);
            }
            return { ...extraFilter, ownerId: new mongoose.Types.ObjectId(requestedOwnerId) };
        }
        return { ...extraFilter };
    }
    return { ...extraFilter, ownerId: req.ownerId };
};

module.exports = {
    requireAuth,
    authorizeRoles,
    buildOwnerScope
};
