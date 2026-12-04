const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const env = require("./config/env");
const connectDB = require("./config/db");
const AppError = require("./utils/AppError");
const logger = require("./middleware/logger");
const { notFound, errorHandler } = require("./middleware/errorHandler");

// Platform Realm Routes
const platformAuthRoutes = require("./routes/platformAuthRoutes");
const platformConsoleRoutes = require("./routes/platformConsoleRoutes");

// Tenant Realm Routes
const authRoutes = require("./routes/authRoutes");
const identityRoutes = require("./routes/identityRoutes");
const staffInviteRoutes = require("./routes/staffInviteRoutes");
const userRoutes = require("./routes/userRoutes");
const planRoutes = require("./routes/planRoutes");
const subscriptionRoutes = require("./routes/subscriptionRoutes");
const operationsRoutes = require("./routes/operationsRoutes");
const publicTableRoutes = require("./routes/publicTableRoutes");

const app = express();

// Trust Vercel / reverse-proxy headers (X-Forwarded-For, X-Forwarded-Proto)
app.set("trust proxy", 1);


const allowedOrigins = [
    ...(Array.isArray(env.allowedOrigins) ? env.allowedOrigins : []),
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL,
    "http://localhost:3000",
    "https://restora-management.vercel.app",
]
    .filter(Boolean)
    .map((origin) => origin.trim().replace(/\/+$/, ""));

const uniqueAllowedOrigins = [...new Set(allowedOrigins)];

const corsOptions = {
    origin(origin, callback) {
        // Allow requests without an Origin header (health checks, server-to-server)
        if (!origin) {
            return callback(null, true);
        }

        const normalizedOrigin = origin.replace(/\/+$/, "");

        if (uniqueAllowedOrigins.includes(normalizedOrigin)) {
            return callback(null, true);
        }

        console.error("CORS blocked origin:", origin);

        return callback(new Error(`CORS origin not allowed: ${origin}`));
    },

    methods: [
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OPTIONS"
    ],

    allowedHeaders: [
        "Content-Type",
        "Authorization",
        "x-owner-id",
        "x-break-glass",
        "x-break-glass-reason"
    ],

    credentials: true,
    optionsSuccessStatus: 204
};


// Security & CORS
app.use(
    helmet({
        crossOriginResourcePolicy: { policy: "cross-origin" }
    })
);
app.use(cors(corsOptions));
app.use(
    "/api",
    rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 500,
        standardHeaders: true,
        legacyHeaders: false
    })
);

// Body parsers, static uploads & logger
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

const uploadsRoot = process.env.VERCEL
    ? path.join("/tmp", "uploads")
    : path.join(__dirname, "uploads");
app.use("/uploads", express.static(uploadsRoot));
app.use(logger);

// Root & Health check (verifies MongoDB Atlas connectivity)
app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Hospitality & POS Multi-Tenant SaaS API",
        health: "/api/health"
    });
});

app.get("/api/health", async (req, res) => {
    try {
        await connectDB();
        res.status(200).json({
            success: true,
            message: "Hospitality & POS Multi-Tenant SaaS API is running",
            environment: env.nodeEnv,
            database: "connected"
        });
    } catch (error) {
        res.status(503).json({
            success: false,
            message: "Database connection failed",
            environment: env.nodeEnv,
            database: "disconnected"
        });
    }
});

// Ensure cached MongoDB connection is ready on all serverless API requests
app.use("/api", async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (error) {
        next(error);
    }
});

// Separated Platform Realm
app.use("/api/platform/auth", platformAuthRoutes);
app.use("/api/platform/console", platformConsoleRoutes);

// Public Table QR Scanner & Online Payment
app.use("/api/public/tables", publicTableRoutes);

// Separated Tenant Realm & Operations
app.use("/api/auth", authRoutes);
app.use("/api/identity", identityRoutes);
app.use("/api/staff/invites", staffInviteRoutes);
app.use("/api/users", userRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/subscriptions", subscriptionRoutes);
app.use("/api", operationsRoutes);

// 404 & global error handler
app.use(notFound);
app.use(errorHandler);

module.exports = app;
