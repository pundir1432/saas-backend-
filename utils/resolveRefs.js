const mongoose = require("mongoose");
const Outlet = require("../models/Outlet");
const Property = require("../models/Property");

function escapeRegex(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function resolveOutletId(tenantId, rawOutletId, user = null) {
    if (rawOutletId && mongoose.Types.ObjectId.isValid(rawOutletId)) {
        return rawOutletId;
    }

    if (typeof rawOutletId === "string" && rawOutletId.trim()) {
        const val = rawOutletId.trim();
        const matched = await Outlet.findOne({
            tenantId,
            $or: [{ code: val.toUpperCase() }, { name: new RegExp(`^${escapeRegex(val)}$`, "i") }]
        }).select("_id");
        if (matched) return matched._id;
    }

    if (user?.outletId) return user.outletId;
    const defaultOutlet = await Outlet.findOne({ tenantId }).sort({ createdAt: 1 }).select("_id");
    return defaultOutlet?._id || null;
}

async function resolvePropertyId(tenantId, rawPropertyId, user = null) {
    if (rawPropertyId && mongoose.Types.ObjectId.isValid(rawPropertyId)) {
        return rawPropertyId;
    }

    if (typeof rawPropertyId === "string" && rawPropertyId.trim()) {
        const val = rawPropertyId.trim();
        const matched = await Property.findOne({
            tenantId,
            name: new RegExp(`^${escapeRegex(val)}$`, "i")
        }).select("_id");
        if (matched) return matched._id;
    }

    if (user?.propertyId) return user.propertyId;
    const defaultProperty = await Property.findOne({ tenantId }).sort({ createdAt: 1 }).select("_id");
    return defaultProperty?._id || null;
}

async function normalizeTenantRefs(tenantId, payload = {}, user = null) {
    const out = { ...payload };
    delete out.tenantId;

    if ("outletId" in out) {
        out.outletId = await resolveOutletId(tenantId, out.outletId, user);
    }
    if ("propertyId" in out) {
        out.propertyId = await resolvePropertyId(tenantId, out.propertyId, user);
    }
    if ("groupId" in out && out.groupId && !mongoose.Types.ObjectId.isValid(out.groupId)) {
        out.groupId = null;
    }
    return out;
}

module.exports = {
    resolveOutletId,
    resolvePropertyId,
    normalizeTenantRefs
};
