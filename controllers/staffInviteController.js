const staffInviteService = require("../services/staffInviteService");

const createInvite = async (req, res, next) => {
    try {
        const data = await staffInviteService.createInvite(
            req.tenantId,
            req.body,
            req.user._id,
            req.ip
        );
        res.status(201).json({
            success: true,
            message: "Staff invite created and OTP generated",
            ...data
        });
    } catch (error) {
        next(error);
    }
};

const verifyInviteOtp = async (req, res, next) => {
    try {
        const data = await staffInviteService.verifyInviteOtp(req.body, req.ip);
        res.status(201).json({
            success: true,
            message: "OTP verified and staff user created",
            ...data
        });
    } catch (error) {
        next(error);
    }
};

const listInvites = async (req, res, next) => {
    try {
        const data = await staffInviteService.listInvites(req.tenantId, req.query);
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

module.exports = { createInvite, verifyInviteOtp, listInvites };
