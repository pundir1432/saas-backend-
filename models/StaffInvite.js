const mongoose = require("mongoose");

const staffInviteSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", default: null },
        name: { type: String, required: true, trim: true },
        phone: { type: String, required: true, trim: true },
        email: { type: String, lowercase: true, trim: true, default: "" },
        role: { type: String, required: true, lowercase: true, trim: true },
        limits: {
            maxDiscountPercent: { type: Number, default: 10 },
            maxRefundAmount: { type: Number, default: 500 },
            maxVoidAmount: { type: Number, default: 500 },
            canOpenCashDrawer: { type: Boolean, default: false }
        },
        otpHash: { type: String, required: true, select: false },
        otpExpiresAt: { type: Date, required: true },
        status: {
            type: String,
            enum: ["pending", "verified", "expired", "canceled"],
            default: "pending"
        },
        createdUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
    },
    { timestamps: true }
);

module.exports = mongoose.model("StaffInvite", staffInviteSchema);
