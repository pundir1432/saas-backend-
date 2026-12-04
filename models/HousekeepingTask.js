const mongoose = require("mongoose");

const housekeepingTaskSchema = new mongoose.Schema(
    {
        tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
        propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", required: true, index: true },
        unitNumber: { type: String, required: true, trim: true },
        taskType: {
            type: String,
            enum: ["cleaning", "turnover", "maintenance", "inspection"],
            default: "cleaning"
        },
        priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
        assignedToUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        notes: { type: String, default: "" },
        status: {
            type: String,
            enum: ["pending", "in_progress", "completed", "inspected"],
            default: "pending",
            index: true
        },
        completedAt: { type: Date, default: null },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

module.exports = mongoose.model("HousekeepingTask", housekeepingTaskSchema);
