const Plan = require("../models/Plan");
const AppError = require("../utils/AppError");
const { buildSlug } = require("../utils/helpers");

async function getAllPlans(includeInactive = false) {
    const filter = includeInactive ? {} : { isActive: true };
    return Plan.find(filter).sort({ priceMonthly: 1 });
}

async function getPlanById(id) {
    const plan = await Plan.findById(id);
    if (!plan) {
        throw new AppError("Plan not found", 404);
    }
    return plan;
}

async function createPlan(payload) {
    const { name, priceMonthly, priceYearly } = payload || {};
    if (!name?.trim() || priceMonthly === undefined || priceYearly === undefined) {
        throw new AppError("name, priceMonthly, and priceYearly are required", 400);
    }

    const slug = payload.slug?.trim().toLowerCase() || buildSlug(name);
    const existing = await Plan.findOne({ slug });
    if (existing) {
        throw new AppError("Plan slug already exists", 409);
    }

    return Plan.create({
        name: name.trim(),
        slug,
        description: payload.description || "",
        priceMonthly: Number(priceMonthly),
        priceYearly: Number(priceYearly),
        currency: payload.currency || "INR",
        maxProperties: Number(payload.maxProperties) || 1,
        maxOutlets: Number(payload.maxOutlets) || 2,
        maxUsers: Number(payload.maxUsers) || 10,
        maxDevices: Number(payload.maxDevices) || 5,
        modules: Array.isArray(payload.modules) ? payload.modules : undefined,
        features: Array.isArray(payload.features) ? payload.features : [],
        isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true
    });
}

async function updatePlan(id, payload) {
    const plan = await Plan.findById(id);
    if (!plan) {
        throw new AppError("Plan not found", 404);
    }

    const updatable = [
        "name",
        "description",
        "priceMonthly",
        "priceYearly",
        "currency",
        "maxProperties",
        "maxOutlets",
        "maxUsers",
        "maxDevices",
        "modules",
        "features",
        "isActive"
    ];

    for (const field of updatable) {
        if (payload[field] !== undefined) {
            plan[field] = payload[field];
        }
    }

    await plan.save();
    return plan;
}

async function deletePlan(id) {
    const plan = await Plan.findById(id);
    if (!plan) {
        throw new AppError("Plan not found", 404);
    }
    plan.isActive = false;
    await plan.save();
    return plan;
}

module.exports = {
    getAllPlans,
    getPlanById,
    createPlan,
    updatePlan,
    deletePlan
};
