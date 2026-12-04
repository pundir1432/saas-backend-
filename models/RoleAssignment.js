const mongoose = require("mongoose");

const roleAssignmentSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        roleId: { type: mongoose.Schema.Types.ObjectId, ref: "Role", required: true },
        scopeType: {
            type: String,
            enum: ["tenant", "group", "property", "outlet"],
            default: "outlet"
        },
        groupId: { type: mongoose.Schema.Types.ObjectId, ref: "Group", default: null },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null },
        outletId: { type: mongoose.Schema.Types.ObjectId, ref: "Outlet", default: null },
        assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("RoleAssignment", roleAssignmentSchema);
