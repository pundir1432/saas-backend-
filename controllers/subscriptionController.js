const subscriptionService = require("../services/subscriptionService");

const getSubscriptions = async (req, res, next) => {
    try {
        const result = await subscriptionService.getAllSubscriptions(req.tenantId, req.query);
        res.status(200).json({ success: true, ...result });
    } catch (error) {
        next(error);
    }
};

const getSubscriptionById = async (req, res, next) => {
    try {
        const subscription = await subscriptionService.getSubscriptionById(
            req.params.id,
            req.tenantId
        );
        res.status(200).json({ success: true, subscription });
    } catch (error) {
        next(error);
    }
};

const subscribeTenant = async (req, res, next) => {
    try {
        const subscription = await subscriptionService.subscribeTenant(
            req.tenantId,
            req.body,
            req.user,
            req.ip
        );
        res.status(201).json({
            success: true,
            message: "Subscription activated",
            subscription
        });
    } catch (error) {
        next(error);
    }
};

const cancelSubscription = async (req, res, next) => {
    try {
        const subscription = await subscriptionService.cancelSubscription(
            req.params.id,
            req.tenantId,
            req.user,
            req.ip
        );
        res.status(200).json({
            success: true,
            message: "Subscription canceled",
            subscription
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getSubscriptions,
    getSubscriptionById,
    subscribeTenant,
    cancelSubscription
};
