const mongoose = require("mongoose");

const approvalRequestSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", default: null },
        requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        actionType: {
            type: String,
            enum: ["discount", "refund", "void_order", "bill_edit", "stock_adjustment", "payout"],
            required: true
        },
        resourceType: { type: String, default: "Order" },
        resourceId: { type: String, default: "" },
        amount: { type: Number, default: 0 },
        percent: { type: Number, default: 0 },
        reason: { type: String, required: true, trim: true },
        status: {
            type: String,
            enum: ["pending", "approved", "rejected"],
            default: "pending",
            index: true
        },
        reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        reviewedAt: { type: Date, default: null },
        reviewNote: { type: String, default: "" }
    },
    { timestamps: true }
);

module.exports = mongoose.model("ApprovalRequest", approvalRequestSchema);
