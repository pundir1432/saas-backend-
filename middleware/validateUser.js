const mongoose = require("mongoose");
const AppError = require("../utils/AppError");

const ALLOWED_STATUSES = ["active", "inactive", "suspended", "locked", "pending"];

const validateObjectId = (paramName = "id") => {
    return (req, res, next) => {
        try {
            const value = req.params[paramName];
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new AppError(`Invalid ${paramName}`, 400);
            }
            next();
        } catch (error) {
            next(error);
        }
    };
};

const validateUserId = validateObjectId("id");

const validateUser = (req, res, next) => {
    try {
        const { name, email, phone, role, status, password, propertyId, outletId, groupId } =
            req.body || {};

        if (typeof name !== "string" || !name.trim()) {
            throw new AppError("name is required", 400);
        }

        if (email !== undefined && email !== "") {
            if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
                throw new AppError("Email is invalid", 400);
            }
        } else if (req.method === "POST" && !phone) {
            throw new AppError("Either email or phone is required", 400);
        }

        if (req.method === "POST") {
            if (typeof password !== "string" || password.length < 6) {
                throw new AppError("Password must be at least 6 characters", 400);
            }
        }

        let normalizedStatus = "active";
        if (status !== undefined) {
            if (typeof status !== "string" || !ALLOWED_STATUSES.includes(status.trim().toLowerCase())) {
                throw new AppError(`Status must be one of: ${ALLOWED_STATUSES.join(", ")}`, 400);
            }
            normalizedStatus = status.trim().toLowerCase();
        }

        for (const [key, val] of Object.entries({ propertyId, outletId, groupId })) {
            if (val && !mongoose.Types.ObjectId.isValid(val)) {
                throw new AppError(`Invalid ${key}`, 400);
            }
        }

        req.body = {
            ...req.body,
            name: name.trim(),
            ...(email !== undefined ? { email: String(email).trim().toLowerCase() } : {}),
            ...(phone !== undefined ? { phone: String(phone).trim() } : {}),
            role: typeof role === "string" && role.trim() ? role.trim().toLowerCase() : "cashier",
            status: normalizedStatus
        };

        next();
    } catch (error) {
        next(error);
    }
};

module.exports = {
    validateObjectId,
    validateUserId,
    validateUser
};
