const mongoose = require("mongoose");

const integrationSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
        provider: {
            type: String,
            enum: ["razorpay", "whatsapp", "zomato", "swiggy", "ota_channel", "tally", "custom_webhook"],
            required: true
        },
        name: { type: String, required: true, trim: true },
        config: { type: mongoose.Schema.Types.Mixed, default: {} },
        status: { type: String, enum: ["active", "inactive"], default: "active" },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Integration", integrationSchema);
