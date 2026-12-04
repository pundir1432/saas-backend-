const ownerService = require("../services/ownerService");

const getOwners = async (req, res, next) => {
    try {
        const result = await ownerService.getAllOwners(req.query);
        res.status(200).json({
            success: true,
            ...result
        });
    } catch (error) {
        next(error);
    }
};

const getOwnerById = async (req, res, next) => {
    try {
        const data = await ownerService.getOwnerById(req.params.id);
        res.status(200).json({
            success: true,
            ...data
        });
    } catch (error) {
        next(error);
    }
};

const createOwner = async (req, res, next) => {
    try {
        const data = await ownerService.createOwner(req.body, req.user._id, req.ip);
        res.status(201).json({
            success: true,
            message: "Owner account created by Super Admin",
            ...data
        });
    } catch (error) {
        next(error);
    }
};

const updateOwner = async (req, res, next) => {
    try {
        const owner = await ownerService.updateOwner(req.params.id, req.body, req.user._id, req.ip);
        res.status(200).json({
            success: true,
            message: "Owner updated successfully",
            owner
        });
    } catch (error) {
        next(error);
    }
};

const updateOwnerStatus = async (req, res, next) => {
    try {
        const owner = await ownerService.updateOwnerStatus(
            req.params.id,
            req.body?.status,
            req.user._id,
            req.ip
        );
        res.status(200).json({
            success: true,
            message:
                owner.status === "active"
                    ? "Owner activated successfully"
                    : "Owner deactivated and logged out immediately",
            owner
        });
    } catch (error) {
        next(error);
    }
};

const deleteOwner = async (req, res, next) => {
    try {
        const owner = await ownerService.deleteOwner(req.params.id);
        res.status(200).json({
            success: true,
            message: "Owner and all associated data deleted",
            owner
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getOwners,
    getOwnerById,
    createOwner,
    updateOwner,
    updateOwnerStatus,
    deleteOwner
};
