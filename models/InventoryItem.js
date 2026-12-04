const mongoose = require("mongoose");

const inventoryItemSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", default: null, index: true },
        name: { type: String, required: true, trim: true },
        sku: { type: String, trim: true, uppercase: true, default: "" },
        category: { type: String, trim: true, default: "General" },
        unit: { type: String, default: "pcs" },
        quantity: { type: Number, default: 0, min: 0 },
        reorderLevel: { type: Number, default: 10, min: 0 },
        costPrice: { type: Number, default: 0, min: 0 },
        status: { type: String, enum: ["active", "inactive"], default: "active" },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("InventoryItem", inventoryItemSchema);
