const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", default: null },
        billId: { type: mongoose.Schema.Types.ObjectId, ref: "Bill", required: true, index: true },
        amount: { type: Number, required: true, min: 0.01 },
        method: {
            type: String,
            enum: ["cash", "card", "upi", "razorpay", "wallet", "room_charge"],
            required: true
        },
        transactionRef: { type: String, default: "" },
        status: {
            type: String,
            enum: ["captured", "pending", "failed", "refunded"],
            default: "captured"
        },
        receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Payment", paymentSchema);
