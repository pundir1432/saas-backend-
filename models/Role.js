const mongoose = require("mongoose");

const roleSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", default: null, index: true },
        name: { type: String, required: true, trim: true },
        key: { type: String, required: true, lowercase: true, trim: true },
        description: { type: String, default: "" },
        permissions: { type: [String], default: [] },
        isSystem: { type: Boolean, default: false },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

roleSchema.index({ tenantId: 1, key: 1 }, { unique: true });

module.exports = mongoose.model("Role", roleSchema);
