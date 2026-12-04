const Subscription = require("../models/Subscription");
const Plan = require("../models/Plan");
const Tenant = require("../models/Tenant");
const AppError = require("../utils/AppError");
const { parsePagination } = require("../utils/helpers");
const { recordAudit } = require("./auditService");

async function getAllSubscriptions(tenantId, query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { tenantId };
    if (query.status) filter.status = query.status.trim().toLowerCase();

    const [subscriptions, total] = await Promise.all([
        Subscription.find(filter).populate("planId").sort({ createdAt: -1 }).skip(skip).limit(limit),
        Subscription.countDocuments(filter)
    ]);

    return { subscriptions, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
}

async function getSubscriptionById(id, tenantId) {
    const sub = await Subscription.findOne({ _id: id, tenantId }).populate("planId");
    if (!sub) throw new AppError("Subscription not found", 404);
    return sub;
}

async function subscribeTenant(tenantId, { planId, billingCycle = "monthly" }, actor, ipAddress = "") {
    if (!planId) throw new AppError("planId is required", 400);
    if (!["monthly", "yearly"].includes(billingCycle)) {
        throw new AppError("billingCycle must be monthly or yearly", 400);
    }

    const plan = await Plan.findOne({ _id: planId, isActive: true });
    if (!plan) throw new AppError("Active plan not found", 404);

    await Subscription.updateMany(
        { tenantId, status: { $in: ["active", "trialing"] } },
        { $set: { status: "canceled", canceledAt: new Date() } }
    );

    const now = new Date();
    const periodEnd = new Date(now);
    if (billingCycle === "yearly") periodEnd.setFullYear(periodEnd.getFullYear() + 1);
    else periodEnd.setMonth(periodEnd.getMonth() + 1);

    const amount = billingCycle === "yearly" ? plan.priceYearly : plan.priceMonthly;
    const subscription = await Subscription.create({
        tenantId,
        planId: plan._id,
        status: "active",
        billingCycle,
        amount,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd
    });

    await Tenant.updateOne({ _id: tenantId }, { $set: { planId: plan._id } });

    await recordAudit({
        realm: "tenant",
        tenantId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "SUBSCRIPTION_UPGRADED",
        resourceType: "Subscription",
        resourceId: subscription._id,
        details: { plan: plan.name, billingCycle, amount },
        ipAddress
    });

    return subscription.populate("planId");
}

async function cancelSubscription(id, tenantId, actor, ipAddress = "") {
    const sub = await Subscription.findOne({ _id: id, tenantId });
    if (!sub) throw new AppError("Subscription not found", 404);
    if (sub.status === "canceled") throw new AppError("Subscription already canceled", 400);

    sub.status = "canceled";
    sub.canceledAt = new Date();
    await sub.save();

    await recordAudit({
        realm: "tenant",
        tenantId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "SUBSCRIPTION_CANCELED",
        resourceType: "Subscription",
        resourceId: sub._id,
        ipAddress
    });

    return sub;
}

module.exports = {
    getAllSubscriptions,
    getSubscriptionById,
    subscribeTenant,
    cancelSubscription
};
