const mongoose = require("mongoose");

const securityEventSchema = new mongoose.Schema(
    {
        realm: { type: String, enum: ["platform", "tenant"], required: true, index: true },
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", default: null, index: true },
        userId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
        email: { type: String, default: "" },
        eventType: {
            type: String,
            enum: [
                "LOGIN_SUCCESS",
                "LOGIN_FAILED",
                "ACCOUNT_LOCKED",
                "LOGOUT",
                "TOKEN_REFRESH",
                "TOKEN_REVOKED",
                "PASSWORD_CHANGED",
                "PASSWORD_RESET_REQUESTED",
                "PASSWORD_RESET_COMPLETED",
                "EMAIL_VERIFIED",
                "ACCOUNT_STATUS_CHANGED",
                "MFA_UPDATED",
                "BREAK_GLASS_ACCESS"
            ],
            required: true
        },
        ipAddress: { type: String, default: "" },
        userAgent: { type: String, default: "" },
        metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
    },
    { timestamps: true }
);

module.exports = mongoose.model("SecurityEvent", securityEventSchema);
