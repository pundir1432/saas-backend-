const AppError = require("../utils/AppError");

const notFound = (req, res, next) => {
    next(new AppError(`Route not found: ${req.originalUrl}`, 404));
};

const errorHandler = (err, req, res, next) => {
    // Invalid JSON payload
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON payload"
        });
    }

    // Mongoose invalid ObjectId / cast error
    if (err.name === "CastError") {
        return res.status(400).json({
            success: false,
            message: `Invalid ${err.path}: ${err.value}`
        });
    }

    // Mongoose schema validation error
    if (err.name === "ValidationError") {
        const message = Object.values(err.errors)
            .map((e) => e.message)
            .join(", ");
        return res.status(400).json({
            success: false,
            message
        });
    }

    // MongoDB duplicate key error
    if (err.code === 11000) {
        const fields = Object.keys(err.keyPattern || {});
        return res.status(409).json({
            success: false,
            message: `Duplicate value for ${fields.join(", ") || "field"}`
        });
    }

    // JWT authentication errors
    if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
    }

    const statusCode = err.statusCode || err.status || 500;
    const message = err.message || "Internal Server Error";

    if (statusCode >= 500) {
        console.error(err.stack);
    }

    res.status(statusCode).json({
        success: false,
        message,
        ...(err.code ? { code: err.code } : {}),
        ...(err.forceLogout ? { forceLogout: true } : {})
    });
};

module.exports = { notFound, errorHandler };
