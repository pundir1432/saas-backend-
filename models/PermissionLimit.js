const mongoose = require("mongoose");

const permissionLimitSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
        roleKey: { type: String, lowercase: true, trim: true, default: "" },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", default: null },
        maxDiscountPercent: { type: Number, default: 10, min: 0, max: 100 },
        maxRefundAmount: { type: Number, default: 500, min: 0 },
        maxVoidAmount: { type: Number, default: 500, min: 0 },
        canOpenCashDrawer: { type: Boolean, default: false },
        canExportReports: { type: Boolean, default: false },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("PermissionLimit", permissionLimitSchema);
