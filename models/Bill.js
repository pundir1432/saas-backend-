const mongoose = require("mongoose");

const billSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", default: null },
        billNumber: { type: String, required: true },
        orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
        bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", default: null },
        customerName: { type: String, default: "Walk-in Guest" },
        customerGstin: { type: String, default: "" },
        subTotal: { type: Number, required: true, min: 0 },
        discount: { type: Number, default: 0, min: 0 },
        taxableAmount: { type: Number, required: true, min: 0 },
        gstRate: { type: Number, default: 5 },
        cgst: { type: Number, default: 0 },
        sgst: { type: Number, default: 0 },
        igst: { type: Number, default: 0 },
        totalTax: { type: Number, default: 0 },
        grandTotal: { type: Number, required: true, min: 0 },
        paidAmount: { type: Number, default: 0, min: 0 },
        status: {
            type: String,
            enum: ["unpaid", "partial", "paid", "void"],
            default: "unpaid",
            index: true
        },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

billSchema.index({ tenantId: 1, billNumber: 1 }, { unique: true });

module.exports = mongoose.model("Bill", billSchema);
