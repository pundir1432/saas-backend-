const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", required: true, index: true },
        tableId: { type: mongoose.Schema.Types.ObjectId, ref: "Table", default: null, index: true },
        tableNumber: { type: String, default: "" },
        orderNumber: { type: String, required: true },
        kotNumber: { type: String, default: "" },
        orderType: {
            type: String,
            enum: ["dine_in", "takeaway", "delivery", "room_service", "camp_service"],
            default: "dine_in"
        },
        source: {
            type: String,
            enum: ["pos", "captain_app", "table_qr", "kiosk", "online"],
            default: "pos"
        },
        tableOrRoom: { type: String, default: "" },
        customerName: { type: String, default: "Walk-in Guest" },
        customerPhone: { type: String, default: "" },
        items: [
            {
                menuItemId: { type: mongoose.Schema.Types.ObjectId, ref: "MenuItem" },
                name: { type: String, required: true },
                quantity: { type: Number, required: true, min: 1 },
                unitPrice: { type: Number, required: true, min: 0 },
                gstRate: { type: Number, default: 5 },
                prepTimeMinutes: { type: Number, default: 15 },
                notes: { type: String, default: "" }
            }
        ],
        subTotal: { type: Number, default: 0 },
        discount: { type: Number, default: 0 },
        status: {
            type: String,
            enum: ["placed", "preparing", "ready", "served", "completed", "canceled"],
            default: "placed",
            index: true
        },
        // Kitchen timer & Ready alarm tracking
        prepTimeMinutes: { type: Number, default: 15, min: 1 },
        kitchenStartedAt: { type: Date, default: null },
        expectedReadyAt: { type: Date, default: null },
        readyAt: { type: Date, default: null },
        servedAt: { type: Date, default: null },
        actualPrepSeconds: { type: Number, default: null },
        alarmTriggered: { type: Boolean, default: false },
        alarmStatus: {
            type: String,
            enum: ["none", "ringing", "acknowledged"],
            default: "none",
            index: true
        },
        alarmTriggeredAt: { type: Date, default: null },
        alarmAcknowledgedAt: { type: Date, default: null },
        alarmAcknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

orderSchema.index({ tenantId: 1, orderNumber: 1 }, { unique: true });

module.exports = mongoose.model("Order", orderSchema);
