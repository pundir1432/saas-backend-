const organizationService = require("../services/organizationService");
const { buildOwnerScope } = require("../middleware/authMiddleware");

const getOrganizations = async (req, res, next) => {
    try {
        const scopeFilter = buildOwnerScope(req);
        const result = await organizationService.getAllOrganizations(scopeFilter, req.query);
        res.status(200).json({
            success: true,
            ...result
        });
    } catch (error) {
        next(error);
    }
};

const getOrganizationById = async (req, res, next) => {
    try {
        const scopeFilter = buildOwnerScope(req);
        const organization = await organizationService.getOrganizationById(req.params.id, scopeFilter);
        res.status(200).json({
            success: true,
            organization
        });
    } catch (error) {
        next(error);
    }
};

const createOrganization = async (req, res, next) => {
    try {
        const targetOwnerId = req.isSuperAdmin && req.body.ownerId ? req.body.ownerId : req.ownerId;
        const organization = await organizationService.createOrganization(
            req.body,
            targetOwnerId,
            req.user._id,
            req.ip
        );
        res.status(201).json({
            success: true,
            message: "Organization created successfully",
            organization
        });
    } catch (error) {
        next(error);
    }
};

const updateOrganization = async (req, res, next) => {
    try {
        const scopeFilter = buildOwnerScope(req);
        const organization = await organizationService.updateOrganization(
            req.params.id,
            req.body,
            scopeFilter,
            req.user._id,
            req.ip
        );
        res.status(200).json({
            success: true,
            message: "Organization updated successfully",
            organization
        });
    } catch (error) {
        next(error);
    }
};

const deleteOrganization = async (req, res, next) => {
    try {
        const scopeFilter = buildOwnerScope(req);
        const organization = await organizationService.deleteOrganization(
            req.params.id,
            scopeFilter,
            req.user._id,
            req.ip
        );
        res.status(200).json({
            success: true,
            message: "Organization deleted successfully",
            organization
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getOrganizations,
    getOrganizationById,
    createOrganization,
    updateOrganization,
    deleteOrganization
};
