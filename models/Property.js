const mongoose = require("mongoose");

const propertySchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        groupId: { type: mongoose.Schema.Types.ObjectId, ref: "Group", default: null, index: true },
        name: { type: String, required: true, trim: true },
        type: {
            type: String,
            enum: ["hotel", "camp", "resort", "restaurant_hub", "other"],
            default: "hotel"
        },
        address: {
            line1: { type: String, default: "" },
            city: { type: String, default: "" },
            state: { type: String, default: "" },
            stateCode: { type: String, default: "" },
            pincode: { type: String, default: "" },
            country: { type: String, default: "India" }
        },
        gstin: { type: String, trim: true, uppercase: true, default: "" },
        phone: { type: String, default: "" },
        email: { type: String, default: "" },
        status: { type: String, enum: ["active", "inactive"], default: "active" },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Property", propertySchema);
