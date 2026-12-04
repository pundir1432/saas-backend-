class AppError extends Error {
    constructor(message, statusCode = 500, options = {}) {
        super(message);
        this.statusCode = statusCode;
        this.status = statusCode;
        this.code = options.code || null;
        this.forceLogout = Boolean(options.forceLogout);
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}

module.exports = AppError;
