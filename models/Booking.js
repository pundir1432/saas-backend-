const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", required: true, index: true },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", default: null },
        bookingNumber: { type: String, required: true },
        guestName: { type: String, required: true, trim: true },
        guestPhone: { type: String, required: true, trim: true },
        guestEmail: { type: String, lowercase: true, trim: true, default: "" },
        unitType: { type: String, enum: ["room", "tent", "cottage", "table"], default: "room" },
        unitNumber: { type: String, required: true, trim: true },
        guestsCount: { type: Number, default: 2, min: 1 },
        checkInDate: { type: Date, required: true },
        checkOutDate: { type: Date, required: true },
        totalAmount: { type: Number, default: 0, min: 0 },
        source: {
            type: String,
            enum: ["direct", "walk_in", "travel_agent", "ota", "whatsapp"],
            default: "direct"
        },
        status: {
            type: String,
            enum: ["confirmed", "checked_in", "checked_out", "canceled"],
            default: "confirmed",
            index: true
        },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

bookingSchema.index({ tenantId: 1, bookingNumber: 1 }, { unique: true });

module.exports = mongoose.model("Booking", bookingSchema);
