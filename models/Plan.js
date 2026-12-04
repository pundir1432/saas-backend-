const mongoose = require("mongoose");

const planSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
        description: { type: String, default: "" },
        priceMonthly: { type: Number, required: true, min: 0 },
        priceYearly: { type: Number, required: true, min: 0 },
        currency: { type: String, default: "INR" },
        maxProperties: { type: Number, default: 1 },
        maxOutlets: { type: Number, default: 2 },
        maxUsers: { type: Number, default: 10 },
        maxDevices: { type: Number, default: 5 },
        modules: {
            type: [String],
            default: ["pos", "menu", "inventory", "billing", "gst", "reports"]
        },
        features: { type: [String], default: [] },
        isActive: { type: Boolean, default: true }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Plan", planSchema);
