require("dotenv").config();

function parseOrigins(rawValue) {
    return String(rawValue || "")
        .split(",")
        .map((origin) => origin.trim().replace(/\/+$/, ""))
        .filter(Boolean);
}

const nodeEnv = process.env.NODE_ENV || "development";
const isProduction = nodeEnv === "production";

const configuredOrigins = [
    ...parseOrigins(process.env.FRONTEND_URL),
    ...parseOrigins(process.env.CLIENT_URL)
];

const devOrigins = isProduction ? [] : ["http://localhost:3000", "http://localhost:5173"];
const allowedOrigins = Array.from(new Set([...configuredOrigins, ...devOrigins]));
const primaryFrontendUrl = configuredOrigins[0] || "http://localhost:3000";

const jwtSecret = process.env.JWT_SECRET || (isProduction ? "" : "dev_tenant_access_secret");
if (isProduction && !jwtSecret) {
    throw new Error("JWT_SECRET environment variable is required in production");
}

const env = {
    port: Number(process.env.PORT) || 5000,
    nodeEnv,
    isProduction,
    mongoUri: process.env.MONGODB_URI || process.env.MONGO_URI || "",
    jwtSecret,
    jwtRefreshSecret:
        process.env.JWT_REFRESH_SECRET || (jwtSecret ? `${jwtSecret}_refresh` : ""),
    platformJwtSecret:
        process.env.PLATFORM_JWT_SECRET || (jwtSecret ? `${jwtSecret}_platform` : ""),
    platformJwtRefreshSecret:
        process.env.PLATFORM_JWT_REFRESH_SECRET ||
        (jwtSecret ? `${jwtSecret}_platform_refresh` : ""),
    jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
    jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
    clientUrl: primaryFrontendUrl,
    primaryFrontendUrl,
    allowedOrigins,
    googleClientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "",
    merchantUpiId: process.env.NEXT_PUBLIC_MERCHANT_UPI_ID || "",
    merchantName: process.env.NEXT_PUBLIC_MERCHANT_NAME || "Merchant",
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || ""
};

module.exports = env;
