const identityService = require("../services/identityService");

const registerDevice = async (req, res, next) => {
    try {
        const data = await identityService.registerDevice(req.tenantId, req.body, req.user, req.ip);
        res.status(201).json({ success: true, message: "Device registered", ...data });
    } catch (error) {
        next(error);
    }
};

const listSessions = async (req, res, next) => {
    try {
        const sessions = await identityService.listMySessions(req.user._id, req.tenantId);
        res.status(200).json({ success: true, sessions });
    } catch (error) {
        next(error);
    }
};

const revokeSession = async (req, res, next) => {
    try {
        const session = await identityService.revokeSessionById(
            req.params.id,
            req.user._id,
            req.tenantId,
            req.ip
        );
        res.status(200).json({ success: true, message: "Session revoked", session });
    } catch (error) {
        next(error);
    }
};

const getLoginHistory = async (req, res, next) => {
    try {
        const data = await identityService.getLoginHistory(req.tenantId, req.user._id, req.query);
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

const createConsentGrant = async (req, res, next) => {
    try {
        const grant = await identityService.createConsentGrant(
            req.tenantId,
            req.body,
            req.user,
            req.ip
        );
        res.status(201).json({ success: true, message: "Support consent granted", grant });
    } catch (error) {
        next(error);
    }
};

const revokeConsentGrant = async (req, res, next) => {
    try {
        const grant = await identityService.revokeConsentGrant(
            req.params.id,
            req.tenantId,
            req.user,
            req.ip
        );
        res.status(200).json({ success: true, message: "Consent grant revoked", grant });
    } catch (error) {
        next(error);
    }
};

const listConsentGrants = async (req, res, next) => {
    try {
        const grants = await identityService.listConsentGrants(req.tenantId);
        res.status(200).json({ success: true, grants });
    } catch (error) {
        next(error);
    }
};

const getCapabilities = async (req, res, next) => {
    try {
        const capabilities = await identityService.getTenantCapabilities(req.tenantId);
        res.status(200).json({ success: true, capabilities });
    } catch (error) {
        next(error);
    }
};

const listRoles = async (req, res, next) => {
    try {
        const roles = await identityService.listRolesForTenant(req.tenantId);
        res.status(200).json({ success: true, roles });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    registerDevice,
    listSessions,
    revokeSession,
    getLoginHistory,
    createConsentGrant,
    revokeConsentGrant,
    listConsentGrants,
    getCapabilities,
    listRoles
};
