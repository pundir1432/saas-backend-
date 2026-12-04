const ActivityLog = require("../models/ActivityLog");
const { parsePagination } = require("../utils/helpers");

async function recordActivity({
    ownerId,
    organizationId = null,
    actorId,
    action,
    resourceType,
    resourceId = null,
    details = {},
    ipAddress = ""
}) {
    try {
        if (!ownerId || !actorId) return null;
        return await ActivityLog.create({
            ownerId,
            organizationId,
            actorId,
            action,
            resourceType,
            resourceId: resourceId ? String(resourceId) : null,
            details,
            ipAddress
        });
    } catch (err) {
        console.error("Failed to record activity log:", err.message);
        return null;
    }
}

async function getActivityLogs(scopeFilter, query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { ...scopeFilter };

    if (query.resourceType && query.resourceType.trim()) {
        filter.resourceType = query.resourceType.trim();
    }
    if (query.action && query.action.trim()) {
        filter.action = { $regex: query.action.trim(), $options: "i" };
    }

    const [logs, total] = await Promise.all([
        ActivityLog.find(filter)
            .populate("actorId", "name email role")
            .populate("organizationId", "name slug")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
        ActivityLog.countDocuments(filter)
    ]);

    return {
        logs,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
    };
}

module.exports = {
    recordActivity,
    getActivityLogs
};
