const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
    {
        tenantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Tenant",
            required: true,
            index: true
        },
        groupId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Group",
            default: null
        },
        propertyId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Property",
            default: null
        },
        outletId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Outlet",
            default: null
        },
        name: { type: String, required: true, trim: true },
        email: { type: String, lowercase: true, trim: true, sparse: true },
        phone: { type: String, trim: true, default: "" },
        passwordHash: { type: String, required: true, select: false },
        userType: {
            type: String,
            enum: [
                "internal",
                "guest",
                "travel_agent",
                "api_client",
                "kiosk",
                "whatsapp_owner",
                "delivery_rider"
            ],
            default: "internal"
        },
        role: {
            type: String,
            default: "owner"
        },
        status: {
            type: String,
            enum: ["active", "inactive", "suspended", "locked", "pending"],
            default: "active",
            index: true
        },
        language: { type: String, default: "en" },
        mfaEnabled: { type: Boolean, default: false },
        mfaSecret: { type: String, select: false, default: null },
        emailVerified: { type: Boolean, default: false },
        emailVerificationTokenHash: { type: String, select: false, default: null },
        passwordResetTokenHash: { type: String, select: false, default: null },
        passwordResetExpiresAt: { type: Date, select: false, default: null },
        failedLoginAttempts: { type: Number, default: 0 },
        lockUntil: { type: Date, default: null },
        lastLogin: { type: Date, default: null },
        tokenVersion: { type: Number, default: 0 },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
    },
    { timestamps: true }
);

userSchema.index({ tenantId: 1, email: 1 }, { unique: true, sparse: true });
userSchema.index({ tenantId: 1, phone: 1 }, { sparse: true });

userSchema.pre("save", async function () {
    if (!this.isModified("passwordHash")) return;
    const salt = await bcrypt.genSalt(10);
    this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
});

userSchema.methods.comparePassword = function (candidatePassword) {
    return bcrypt.compare(candidatePassword, this.passwordHash);
};

module.exports = mongoose.model("User", userSchema);
