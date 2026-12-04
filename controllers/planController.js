const planService = require("../services/planService");

const getPlans = async (req, res, next) => {
    try {
        const includeInactive = req.query.includeInactive === "true";
        const plans = await planService.getAllPlans(includeInactive);
        res.status(200).json({
            success: true,
            plans
        });
    } catch (error) {
        next(error);
    }
};

const getPlanById = async (req, res, next) => {
    try {
        const plan = await planService.getPlanById(req.params.id);
        res.status(200).json({
            success: true,
            plan
        });
    } catch (error) {
        next(error);
    }
};

const createPlan = async (req, res, next) => {
    try {
        const plan = await planService.createPlan(req.body);
        res.status(201).json({
            success: true,
            message: "Plan created successfully",
            plan
        });
    } catch (error) {
        next(error);
    }
};

const updatePlan = async (req, res, next) => {
    try {
        const plan = await planService.updatePlan(req.params.id, req.body);
        res.status(200).json({
            success: true,
            message: "Plan updated successfully",
            plan
        });
    } catch (error) {
        next(error);
    }
};

const deletePlan = async (req, res, next) => {
    try {
        const plan = await planService.deletePlan(req.params.id);
        res.status(200).json({
            success: true,
            message: "Plan deactivated successfully",
            plan
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getPlans,
    getPlanById,
    createPlan,
    updatePlan,
    deletePlan
};
