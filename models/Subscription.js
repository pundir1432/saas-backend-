const mongoose = require("mongoose");

const subscriptionSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        planId: { type: mongoose.Schema.Types.ObjectId, ref: "Plan", required: true },
        status: {
            type: String,
            enum: ["trialing", "active", "past_due", "canceled"],
            default: "trialing"
        },
        billingCycle: {
            type: String,
            enum: ["monthly", "yearly"],
            default: "monthly"
        },
        amount: { type: Number, required: true, min: 0 },
        trialEndsAt: { type: Date, default: null },
        currentPeriodStart: { type: Date, default: Date.now },
        currentPeriodEnd: { type: Date, required: true },
        canceledAt: { type: Date, default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Subscription", subscriptionSchema);
