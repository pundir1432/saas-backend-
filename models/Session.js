const mongoose = require("mongoose");

const sessionSchema = new mongoose.Schema(
    {
        realm: {
            type: String,
            enum: ["platform", "tenant"],
            required: true,
            index: true
        },
        userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", default: null, index: true },
        refreshTokenHash: { type: String, required: true, select: false },
        deviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Device", default: null },
        ipAddress: { type: String, default: "" },
        userAgent: { type: String, default: "" },
        isRevoked: { type: Boolean, default: false, index: true },
        revokedAt: { type: Date, default: null },
        revokeReason: { type: String, default: "" },
        expiresAt: { type: Date, required: true, index: true },
        lastActivityAt: { type: Date, default: Date.now }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Session", sessionSchema);
