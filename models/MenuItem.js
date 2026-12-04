const mongoose = require("mongoose");

const menuItemSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", default: null, index: true },
        externalId: { type: String, trim: true, default: "", index: true },
        name: { type: String, required: true, trim: true },
        category: { type: String, required: true, trim: true },
        description: { type: String, default: "" },
        price: { type: Number, required: true, min: 0 },
        gstRate: { type: Number, default: 5, min: 0 },
        prepTimeMinutes: { type: Number, default: 15, min: 1 },
        image: { type: String, default: "" },
        imageUrl: { type: String, default: "" },
        isVeg: { type: Boolean, default: true },
        isAvailable: { type: Boolean, default: true },
        variants: [{ name: String, price: Number }],
        status: { type: String, enum: ["active", "inactive"], default: "active" },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("MenuItem", menuItemSchema);
