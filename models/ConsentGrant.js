const mongoose = require("mongoose");

const consentGrantSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        grantedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        platformUserId: { type: mongoose.Schema.Types.ObjectId, ref: "PlatformUser", required: true, index: true },
        scopes: {
            type: [String],
            default: ["read:diagnostics", "read:users", "read:orders"]
        },
        reason: { type: String, required: true, trim: true },
        isBreakGlass: { type: Boolean, default: false },
        status: {
            type: String,
            enum: ["active", "revoked", "expired"],
            default: "active"
        },
        expiresAt: { type: Date, required: true, index: true },
        revokedAt: { type: Date, default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("ConsentGrant", consentGrantSchema);
