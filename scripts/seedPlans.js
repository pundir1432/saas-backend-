const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Plan = require("../models/Plan");
const PlatformUser = require("../models/PlatformUser");
const Role = require("../models/Role");
const FeatureFlag = require("../models/FeatureFlag");

const defaultPlans = [
    {
        name: "Free",
        slug: "free",
        description: "14-day trial for single restaurant, cafe, or camp",
        priceMonthly: 0,
        priceYearly: 0,
        currency: "INR",
        maxProperties: 1,
        maxOutlets: 1,
        maxUsers: 5,
        maxDevices: 2,
        modules: ["pos", "menu", "orders", "bills", "gst", "dashboard"],
        features: ["1 Property", "1 Outlet", "Up to 5 staff", "Basic POS & GST billing"]
    },
    {
        name: "Starter",
        slug: "starter",
        description: "POS, inventory, GST billing & bookings for growing outlets",
        priceMonthly: 1499,
        priceYearly: 14990,
        currency: "INR",
        maxProperties: 2,
        maxOutlets: 5,
        maxUsers: 25,
        maxDevices: 10,
        modules: ["pos", "menu", "inventory", "orders", "bills", "payments", "gst", "bookings", "reports"],
        features: ["2 Properties", "5 Outlets", "25 Staff", "Inventory & Bookings"]
    },
    {
        name: "Pro",
        slug: "pro",
        description: "Full hotel, camp, restaurant, housekeeping & approval workflows",
        priceMonthly: 3999,
        priceYearly: 39990,
        currency: "INR",
        maxProperties: 10,
        maxOutlets: 30,
        maxUsers: 150,
        maxDevices: 50,
        modules: ["*"],
        features: ["10 Properties", "30 Outlets", "150 Staff", "Housekeeping", "Approvals & Integrations"]
    },
    {
        name: "Enterprise",
        slug: "enterprise",
        description: "Multi-group hospitality chain with custom limits & SLA",
        priceMonthly: 9999,
        priceYearly: 99990,
        currency: "INR",
        maxProperties: 100,
        maxOutlets: 500,
        maxUsers: 2000,
        maxDevices: 500,
        modules: ["*"],
        features: ["100 Properties", "500 Outlets", "2000 Staff", "Dedicated Support & Audit"]
    }
];

const systemRoles = [
    { name: "Tenant Owner", key: "owner", permissions: ["*"], isSystem: true },
    { name: "Group / Regional Manager", key: "group_manager", permissions: ["properties:*", "outlets:*", "users:read", "reports:read", "approvals:review"], isSystem: true },
    { name: "Property Manager", key: "property_manager", permissions: ["outlets:*", "bookings:*", "housekeeping:*", "menu:*", "inventory:*", "approvals:review"], isSystem: true },
    { name: "Outlet Manager", key: "outlet_manager", permissions: ["orders:*", "bills:*", "payments:*", "menu:*", "inventory:*", "approvals:review"], isSystem: true },
    { name: "Accountant", key: "accountant", permissions: ["bills:read", "payments:read", "reports:read", "gst:read", "audit:read"], isSystem: true },
    { name: "External Auditor", key: "external_auditor", permissions: ["reports:read", "gst:read", "audit:read"], isSystem: true },
    { name: "IT Admin", key: "it_admin", permissions: ["devices:*", "integrations:*", "users:*", "roles:*"], isSystem: true },
    { name: "Cashier", key: "cashier", permissions: ["orders:create", "orders:read", "bills:*", "payments:create"], isSystem: true },
    { name: "Captain", key: "captain", permissions: ["orders:create", "orders:read", "menu:read"], isSystem: true },
    { name: "Kitchen", key: "kitchen", permissions: ["orders:read", "orders:status", "inventory:read"], isSystem: true },
    { name: "Front Desk", key: "front_desk", permissions: ["bookings:*", "bills:*", "payments:create"], isSystem: true },
    { name: "Housekeeping", key: "housekeeping", permissions: ["housekeeping:*"], isSystem: true }
];

const defaultFlags = [
    { key: "whatsapp_notifications", description: "Enable WhatsApp order & bill notifications", enabled: true },
    { key: "kds_ready_board", description: "Enable Kitchen Display & TV Ready Board", enabled: true },
    { key: "razorpay_upi", description: "Enable Razorpay & UPI payment capture", enabled: true }
];

async function seed() {
    await connectDB();

    for (const plan of defaultPlans) {
        await Plan.findOneAndUpdate({ slug: plan.slug }, plan, {
            upsert: true,
            returnDocument: "after",
            setDefaultsOnInsert: true
        });
    }

    for (const role of systemRoles) {
        await Role.findOneAndUpdate({ tenantId: null, key: role.key }, role, {
            upsert: true,
            returnDocument: "after",
            setDefaultsOnInsert: true
        });
    }

    for (const flag of defaultFlags) {
        await FeatureFlag.findOneAndUpdate({ key: flag.key, tenantId: null }, flag, {
            upsert: true,
            returnDocument: "after",
            setDefaultsOnInsert: true
        });
    }

    const platformOwnerEmail = process.env.PLATFORM_OWNER_EMAIL || "platform@saas.local";
    const platformOwnerPassword = process.env.PLATFORM_OWNER_PASSWORD || "Platform@123456";

    const existingPlatformOwner = await PlatformUser.findOne({ email: platformOwnerEmail });
    if (!existingPlatformOwner) {
        await PlatformUser.create({
            name: "Platform Owner",
            email: platformOwnerEmail,
            passwordHash: platformOwnerPassword,
            role: "platform_owner",
            status: "active"
        });
        console.log(`Seeded platform_owner: ${platformOwnerEmail}`);
    }

    console.log("Seeded Plans, System Roles, Feature Flags, and Platform Owner.");
    await mongoose.disconnect();
}

seed().catch((err) => {
    console.error("Seed failed:", err.message);
    process.exit(1);
});
