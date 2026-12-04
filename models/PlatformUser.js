const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const platformUserSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        phone: { type: String, trim: true, default: "" },
        passwordHash: { type: String, required: true, select: false },
        role: {
            type: String,
            enum: [
                "platform_owner",
                "platform_admin",
                "support_agent",
                "billing_finance",
                "sales_partner_manager",
                "security_compliance",
                "developer_devops"
            ],
            default: "platform_admin"
        },
        status: {
            type: String,
            enum: ["active", "inactive", "suspended", "locked"],
            default: "active"
        },
        language: { type: String, default: "en" },
        mfaEnabled: { type: Boolean, default: false },
        mfaSecret: { type: String, select: false, default: null },
        emailVerified: { type: Boolean, default: true },
        failedLoginAttempts: { type: Number, default: 0 },
        lockUntil: { type: Date, default: null },
        lastLogin: { type: Date, default: null },
        tokenVersion: { type: Number, default: 0 }
    },
    { timestamps: true }
);

platformUserSchema.pre("save", async function () {
    if (!this.isModified("passwordHash")) return;
    const salt = await bcrypt.genSalt(10);
    this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
});

platformUserSchema.methods.comparePassword = function (candidatePassword) {
    return bcrypt.compare(candidatePassword, this.passwordHash);
};

module.exports = mongoose.model("PlatformUser", platformUserSchema);
