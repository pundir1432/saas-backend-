const mongoose = require("mongoose");

const platformBillingSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        planId: { type: mongoose.Schema.Types.ObjectId, ref: "Plan", required: true },
        invoiceNumber: { type: String, required: true, unique: true },
        amount: { type: Number, required: true, min: 0 },
        currency: { type: String, default: "INR" },
        billingCycle: { type: String, enum: ["monthly", "yearly"], default: "monthly" },
        status: { type: String, enum: ["pending", "paid", "failed", "refunded"], default: "paid" },
        paidAt: { type: Date, default: null },
        paymentRef: { type: String, default: "" },
        notes: { type: String, default: "" }
    },
    { timestamps: true }
);

module.exports = mongoose.model("PlatformBilling", platformBillingSchema);
