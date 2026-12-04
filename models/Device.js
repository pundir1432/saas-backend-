const mongoose = require("mongoose");

const deviceSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", default: null },
        name: { type: String, required: true, trim: true },
        deviceType: {
            type: String,
            enum: ["pos", "kiosk", "kds", "tv_ready_board", "handheld", "printer", "api_client"],
            default: "pos"
        },
        deviceIdentifier: { type: String, required: true, trim: true },
        deviceSecretHash: { type: String, select: false, default: null },
        assignedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        status: { type: String, enum: ["active", "inactive", "revoked"], default: "active" },
        lastSeenAt: { type: Date, default: null },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

deviceSchema.index({ tenantId: 1, deviceIdentifier: 1 }, { unique: true });

module.exports = mongoose.model("Device", deviceSchema);
