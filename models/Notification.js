const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        recipientUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
        channel: {
            type: String,
            enum: ["in_app", "email", "sms", "whatsapp"],
            default: "in_app"
        },
        title: { type: String, required: true, trim: true },
        message: { type: String, required: true },
        isRead: { type: Boolean, default: false },
        readAt: { type: Date, default: null },
        metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Notification", notificationSchema);
