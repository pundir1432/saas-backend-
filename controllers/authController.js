const tenantAuthService = require("../services/tenantAuthService");
const AppError = require("../utils/AppError");

const register = (req, res, next) => {
    next(
        new AppError(
            "Self-registration is disabled. Tenants/Owners are created by Platform Admin, and Staff join via OTP Invite.",
            403,
            { code: "REGISTRATION_DISABLED" }
        )
    );
};

const login = async (req, res, next) => {
    try {
        const data = await tenantAuthService.loginTenantUser(
            req.body,
            req.ip,
            req.headers["user-agent"] || ""
        );
        res.status(200).json({ success: true, message: "Login successful", ...data });
    } catch (error) {
        next(error);
    }
};

const refresh = async (req, res, next) => {
    try {
        const data = await tenantAuthService.refreshTenantToken(
            req.body?.refreshToken,
            req.ip,
            req.headers["user-agent"] || ""
        );
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

const logout = async (req, res, next) => {
    try {
        await tenantAuthService.logoutSession(req.sessionId, req.user, req.ip);
        res.status(200).json({ success: true, message: "Logged out successfully" });
    } catch (error) {
        next(error);
    }
};

const logoutAll = async (req, res, next) => {
    try {
        await tenantAuthService.logoutAllSessions(req.user, req.ip);
        res.status(200).json({ success: true, message: "All sessions revoked" });
    } catch (error) {
        next(error);
    }
};

const getMe = async (req, res, next) => {
    try {
        const profile = await tenantAuthService.getCurrentProfile(req.user, req.tenant);
        res.status(200).json({ success: true, ...profile });
    } catch (error) {
        next(error);
    }
};

const changePassword = async (req, res, next) => {
    try {
        await tenantAuthService.changePassword(
            req.user._id,
            req.body?.currentPassword,
            req.body?.newPassword,
            req.ip
        );
        res.status(200).json({ success: true, message: "Password updated and sessions revoked" });
    } catch (error) {
        next(error);
    }
};

const forgotPassword = async (req, res, next) => {
    try {
        const result = await tenantAuthService.requestPasswordReset(req.body?.email, req.ip);
        res.status(200).json({ success: true, ...result });
    } catch (error) {
        next(error);
    }
};

const resetPassword = async (req, res, next) => {
    try {
        await tenantAuthService.resetPassword(req.body?.token, req.body?.newPassword, req.ip);
        res.status(200).json({ success: true, message: "Password reset successfully" });
    } catch (error) {
        next(error);
    }
};

const verifyEmail = async (req, res, next) => {
    try {
        const user = await tenantAuthService.verifyEmailToken(req.body?.token || req.query?.token, req.ip);
        res.status(200).json({ success: true, message: "Email verified", user });
    } catch (error) {
        next(error);
    }
};

const updateMfa = async (req, res, next) => {
    try {
        const result = await tenantAuthService.updateMfaSetting(
            req.user._id,
            req.body?.enabled,
            req.ip
        );
        res.status(200).json({ success: true, ...result });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    register,
    login,
    refresh,
    logout,
    logoutAll,
    getMe,
    changePassword,
    forgotPassword,
    resetPassword,
    verifyEmail,
    updateMfa
};
