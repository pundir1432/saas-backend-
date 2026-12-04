const AuditEvent = require("../models/AuditEvent");
const SecurityEvent = require("../models/SecurityEvent");
const { parsePagination } = require("../utils/helpers");

async function recordAudit({
    realm = "tenant",
    tenantId = null,
    propertyId = null,
    outletId = null,
    actorId,
    actorRole = "",
    action,
    resourceType,
    resourceId = null,
    consentGrantId = null,
    details = {},
    ipAddress = ""
}) {
    try {
        if (!actorId) return null;
        return await AuditEvent.create({
            realm,
            tenantId,
            propertyId,
            outletId,
            actorId,
            actorRole,
            action,
            resourceType,
            resourceId: resourceId ? String(resourceId) : null,
            consentGrantId,
            details,
            ipAddress
        });
    } catch (err) {
        console.error("Failed to write audit event:", err.message);
        return null;
    }
}

async function recordSecurityEvent({
    realm,
    tenantId = null,
    userId = null,
    email = "",
    eventType,
    ipAddress = "",
    userAgent = "",
    metadata = {}
}) {
    try {
        return await SecurityEvent.create({
            realm,
            tenantId,
            userId,
            email,
            eventType,
            ipAddress,
            userAgent,
            metadata
        });
    } catch (err) {
        console.error("Failed to write security event:", err.message);
        return null;
    }
}

async function getAuditEvents(scopeFilter, query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { ...scopeFilter };
    if (query.resourceType) filter.resourceType = query.resourceType;
    if (query.action) filter.action = { $regex: query.action.trim(), $options: "i" };

    const [events, total] = await Promise.all([
        AuditEvent.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        AuditEvent.countDocuments(filter)
    ]);

    return { events, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
}

async function getSecurityEvents(scopeFilter, query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { ...scopeFilter };
    if (query.eventType) filter.eventType = query.eventType;

    const [events, total] = await Promise.all([
        SecurityEvent.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        SecurityEvent.countDocuments(filter)
    ]);

    return { events, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
}

module.exports = {
    recordAudit,
    recordSecurityEvent,
    getAuditEvents,
    getSecurityEvents
};
