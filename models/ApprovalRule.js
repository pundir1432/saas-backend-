const mongoose = require("mongoose");

const approvalRuleSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", default: null },
        actionType: {
            type: String,
            enum: ["discount", "refund", "void_order", "bill_edit", "stock_adjustment", "payout"],
            required: true
        },
        thresholdAmount: { type: Number, default: 0, min: 0 },
        thresholdPercent: { type: Number, default: 0, min: 0 },
        approverRoles: { type: [String], default: ["owner", "outlet_manager", "property_manager"] },
        isActive: { type: Boolean, default: true },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("ApprovalRule", approvalRuleSchema);
