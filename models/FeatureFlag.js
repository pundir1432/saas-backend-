const mongoose = require("mongoose");

const featureFlagSchema = new mongoose.Schema(
    {
        key: { type: String, required: true, trim: true, lowercase: true },
        description: { type: String, default: "" },
        enabled: { type: Boolean, default: false },
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", default: null, index: true },
        planSlugs: { type: [String], default: [] }
    },
    { timestamps: true }
);

featureFlagSchema.index({ key: 1, tenantId: 1 }, { unique: true });

module.exports = mongoose.model("FeatureFlag", featureFlagSchema);
