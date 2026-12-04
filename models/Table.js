const mongoose = require("mongoose");

const tableSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", required: true, index: true },
        tableNumber: { type: String, required: true, trim: true },
        name: { type: String, trim: true, default: "" },
        area: { type: String, trim: true, default: "Main Hall" },
        capacity: { type: Number, default: 4, min: 1 },
        qrToken: { type: String, required: true, unique: true, index: true },
        qrUrl: { type: String, default: "" },
        status: {
            type: String,
            enum: ["available", "occupied", "reserved", "cleaning"],
            default: "available",
            index: true
        },
        currentOrderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
        currentBillId: { type: mongoose.Schema.Types.ObjectId, ref: "Bill", default: null },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

tableSchema.index({ tenantId: 1, outletId: 1, tableNumber: 1 }, { unique: true });

module.exports = mongoose.model("Table", tableSchema);
