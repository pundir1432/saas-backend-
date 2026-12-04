const platformAuthService = require("../services/platformAuthService");

const login = async (req, res, next) => {
    try {
        const data = await platformAuthService.loginPlatformUser(
            req.body,
            req.ip,
            req.headers["user-agent"] || ""
        );
        res.status(200).json({ success: true, message: "Platform login successful", ...data });
    } catch (error) {
        next(error);
    }
};

const refresh = async (req, res, next) => {
    try {
        const data = await platformAuthService.refreshPlatformToken(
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
        await platformAuthService.logoutPlatformSession(
            req.platformSession?._id,
            req.platformUser,
            req.ip
        );
        res.status(200).json({ success: true, message: "Logged out from Platform realm" });
    } catch (error) {
        next(error);
    }
};

const getMe = (req, res) => {
    res.status(200).json({
        success: true,
        user: platformAuthService.sanitizePlatformUser(req.platformUser)
    });
};

const changePassword = async (req, res, next) => {
    try {
        await platformAuthService.changePlatformPassword(
            req.platformUser._id,
            req.body?.currentPassword,
            req.body?.newPassword,
            req.ip
        );
        res.status(200).json({ success: true, message: "Platform password updated" });
    } catch (error) {
        next(error);
    }
};

module.exports = { login, refresh, logout, getMe, changePassword };
