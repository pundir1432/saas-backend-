const platformConsoleService = require("../services/platformConsoleService");
const auditService = require("../services/auditService");

const getOverview = async (req, res, next) => {
    try {
        const overview = await platformConsoleService.getPlatformOverview();
        res.status(200).json({ success: true, overview });
    } catch (error) {
        next(error);
    }
};

const listTenants = async (req, res, next) => {
    try {
        const data = await platformConsoleService.listTenants(req.query);
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

const getTenantSummary = async (req, res, next) => {
    try {
        const data = await platformConsoleService.getTenantSummary(req.params.tenantId);
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

const createTenant = async (req, res, next) => {
    try {
        const data = await platformConsoleService.createTenantWithOwner(
            req.body,
            req.platformUser,
            req.ip
        );
        res.status(201).json({
            success: true,
            message: "Tenant and owner created successfully",
            ...data
        });
    } catch (error) {
        next(error);
    }
};

const updateTenantStatus = async (req, res, next) => {
    try {
        const tenant = await platformConsoleService.updateTenantStatus(
            req.params.tenantId,
            req.body?.status,
            req.platformUser,
            req.ip
        );
        res.status(200).json({
            success: true,
            message:
                tenant.status === "active"
                    ? "Tenant activated"
                    : "Tenant deactivated and all active sessions revoked",
            tenant
        });
    } catch (error) {
        next(error);
    }
};

const getConsentedDiagnostics = async (req, res, next) => {
    try {
        const diagnostics = await platformConsoleService.getConsentedTenantDiagnostics(
            req.scopedTenantId
        );
        res.status(200).json({
            success: true,
            consentGrantId: req.consentGrant?._id || null,
            diagnostics
        });
    } catch (error) {
        next(error);
    }
};

const listBilling = async (req, res, next) => {
    try {
        const data = await platformConsoleService.listBillingRecords(req.query);
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

const listFeatureFlags = async (req, res, next) => {
    try {
        const flags = await platformConsoleService.listFeatureFlags(req.query);
        res.status(200).json({ success: true, flags });
    } catch (error) {
        next(error);
    }
};

const upsertFeatureFlag = async (req, res, next) => {
    try {
        const flag = await platformConsoleService.upsertFeatureFlag(req.body);
        res.status(200).json({ success: true, flag });
    } catch (error) {
        next(error);
    }
};

const getPlatformAuditLogs = async (req, res, next) => {
    try {
        const data = await auditService.getAuditEvents({ realm: "platform" }, req.query);
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

const getPlatformSecurityEvents = async (req, res, next) => {
    try {
        const data = await auditService.getSecurityEvents({ realm: "platform" }, req.query);
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getOverview,
    listTenants,
    getTenantSummary,
    createTenant,
    updateTenantStatus,
    getConsentedDiagnostics,
    listBilling,
    listFeatureFlags,
    upsertFeatureFlag,
    getPlatformAuditLogs,
    getPlatformSecurityEvents
};
