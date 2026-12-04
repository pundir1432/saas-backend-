const mongoose = require("mongoose");

const outletSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        groupId: { type: mongoose.Schema.Types.ObjectId, ref: "Group", default: null },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", required: true, index: true },
        name: { type: String, required: true, trim: true },
        outletType: {
            type: String,
            enum: ["restaurant", "cafe", "bar", "kitchen", "front_desk", "camp_desk", "retail"],
            default: "restaurant"
        },
        code: { type: String, trim: true, uppercase: true, default: "" },
        status: { type: String, enum: ["active", "inactive"], default: "active" },
        settings: {
            gstRate: { type: Number, default: 5 },
            serviceChargePercent: { type: Number, default: 0 },
            kotEnabled: { type: Boolean, default: true }
        },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Outlet", outletSchema);
