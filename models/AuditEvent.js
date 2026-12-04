const mongoose = require("mongoose");

const auditEventSchema = new mongoose.Schema(
    {
        realm: { type: String, enum: ["platform", "tenant"], default: "tenant", index: true },
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", default: null, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", default: null },
        actorId: { type: mongoose.Schema.Types.ObjectId, required: true },
        actorRole: { type: String, default: "" },
        action: { type: String, required: true, trim: true },
        resourceType: { type: String, required: true, trim: true },
        resourceId: { type: String, default: null },
        consentGrantId: { type: mongoose.Schema.Types.ObjectId, ref: "ConsentGrant", default: null },
        details: { type: mongoose.Schema.Types.Mixed, default: {} },
        ipAddress: { type: String, default: "" }
    },
    { timestamps: true }
);

module.exports = mongoose.model("AuditEvent", auditEventSchema);
