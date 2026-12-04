const mongoose = require("mongoose");

const organizationSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, "Organization name is required"],
            trim: true
        },
        slug: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        ownerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        status: {
            type: String,
            enum: ["active", "suspended"],
            default: "active"
        },
        industry: {
            type: String,
            trim: true,
            default: ""
        },
        settings: {
            timezone: { type: String, default: "UTC" },
            currency: { type: String, default: "USD" }
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Organization", organizationSchema);
