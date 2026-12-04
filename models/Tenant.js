const mongoose = require("mongoose");

const tenantSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
        businessType: {
            type: String,
            enum: ["restaurant", "hotel", "camp", "resort", "cafe", "multi_concept"],
            default: "multi_concept"
        },
        ownerUserId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
            index: true
        },
        planId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Plan",
            default: null
        },
        status: {
            type: String,
            enum: ["active", "inactive", "suspended"],
            default: "active",
            index: true
        },
        billingEmail: { type: String, lowercase: true, trim: true, default: "" },
        phone: { type: String, trim: true, default: "" },
        gstin: { type: String, trim: true, uppercase: true, default: "" },
        stateCode: { type: String, trim: true, default: "" },
        settings: {
            currency: { type: String, default: "INR" },
            timezone: { type: String, default: "Asia/Kolkata" },
            language: { type: String, default: "en" },
            defaultGstRate: { type: Number, default: 5 },
            invoicePrefix: { type: String, default: "INV" }
        },
        createdByPlatformUserId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "PlatformUser",
            default: null
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Tenant", tenantSchema);
