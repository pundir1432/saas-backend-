const User = require("../models/User");
const Organization = require("../models/Organization");
const Subscription = require("../models/Subscription");
const ActivityLog = require("../models/ActivityLog");

async function getOverview(scopeFilter) {
    const [
        totalUsers,
        activeUsers,
        suspendedUsers,
        totalOrganizations,
        activeSubscriptions,
        mrrResult,
        recentLogs
    ] = await Promise.all([
        User.countDocuments(scopeFilter),
        User.countDocuments({ ...scopeFilter, status: "active" }),
        User.countDocuments({ ...scopeFilter, status: "suspended" }),
        Organization.countDocuments(scopeFilter),
        Subscription.countDocuments({ ...scopeFilter, status: { $in: ["active", "trialing"] } }),
        Subscription.aggregate([
            { $match: { ...scopeFilter, status: "active" } },
            {
                $project: {
                    monthlyAmount: {
                        $cond: [
                            { $eq: ["$billingCycle", "yearly"] },
                            { $divide: ["$amount", 12] },
                            "$amount"
                        ]
                    }
                }
            },
            { $group: { _id: null, mrr: { $sum: "$monthlyAmount" } } }
        ]),
        ActivityLog.find(scopeFilter)
            .populate("actorId", "name email role")
            .sort({ createdAt: -1 })
            .limit(10)
    ]);

    const monthlyRecurringRevenue = mrrResult[0]?.mrr ? Number(mrrResult[0].mrr.toFixed(2)) : 0;

    return {
        totalUsers,
        activeUsers,
        suspendedUsers,
        totalOrganizations,
        activeSubscriptions,
        monthlyRecurringRevenue,
        recentLogs
    };
}

module.exports = {
    getOverview
};
