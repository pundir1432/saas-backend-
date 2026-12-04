const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const env = require("../config/env");
const User = require("../models/User");
const Tenant = require("../models/Tenant");
const Session = require("../models/Session");
const Table = require("../models/Table");
const Outlet = require("../models/Outlet");
const { setSocketServer } = require("../utils/kitchenEvents");

function initSocketServer(httpServer) {
    const io = new Server(httpServer, {
        cors: {
            origin: env.allowedOrigins,
            methods: ["GET", "POST"],
            credentials: true
        }
    });

    io.use(async (socket, next) => {
        try {
            const rawAuth =
                socket.handshake.auth?.token ||
                socket.handshake.query?.token ||
                socket.handshake.headers?.authorization ||
                "";
            const token = String(rawAuth).startsWith("Bearer ")
                ? String(rawAuth).slice(7).trim()
                : String(rawAuth).trim();

            const qrToken = String(
                socket.handshake.auth?.qrToken || socket.handshake.query?.qrToken || ""
            ).trim();

            // 1. Authenticated Tenant Staff / Owner / Kitchen / Ready Board socket
            if (token) {
                const decoded = jwt.verify(token, env.jwtSecret);
                if (decoded.realm !== "tenant") {
                    return next(new Error("Invalid socket authentication realm"));
                }

                const user = await User.findById(decoded.userId);
                if (!user || user.status !== "active") {
                    return next(new Error("Account is inactive or missing"));
                }

                if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
                    return next(new Error("Session invalidated"));
                }

                const tenant = await Tenant.findById(user.tenantId);
                if (!tenant || tenant.status !== "active") {
                    return next(new Error("Tenant organization is deactivated"));
                }

                if (decoded.sessionId) {
                    const session = await Session.findOne({
                        _id: decoded.sessionId,
                        realm: "tenant",
                        userId: user._id,
                        isRevoked: false,
                        expiresAt: { $gt: new Date() }
                    });
                    if (!session) {
                        return next(new Error("Session expired or revoked"));
                    }
                }

                socket.data = {
                    mode: "tenant",
                    userId: String(user._id),
                    tenantId: String(tenant._id),
                    role: user.role,
                    outletId: user.outletId ? String(user.outletId) : null
                };
                return next();
            }

            // 2. Public Customer Table QR socket (live order timer & payment status)
            if (qrToken) {
                const table = await Table.findOne({ qrToken });
                if (!table) return next(new Error("Invalid table QR token"));

                const tenant = await Tenant.findById(table.tenantId).select("status");
                if (!tenant || tenant.status !== "active") {
                    return next(new Error("Tenant is inactive"));
                }

                socket.data = {
                    mode: "table_qr",
                    tenantId: String(table.tenantId),
                    tableId: String(table._id),
                    tableNumber: table.tableNumber
                };
                return next();
            }

            return next(new Error("Socket authentication token or qrToken is required"));
        } catch (err) {
            return next(new Error(err.message || "Socket authentication failed"));
        }
    });

    io.on("connection", (socket) => {
        if (socket.data.mode === "tenant") {
            socket.join(`tenant:${socket.data.tenantId}`);
            socket.join(`user:${socket.data.userId}`);
            if (socket.data.outletId) {
                socket.join(`outlet:${socket.data.outletId}`);
            }

            socket.on("join:outlet", async (outletId) => {
                if (!outletId) return;
                const outlet = await Outlet.findOne({
                    _id: outletId,
                    tenantId: socket.data.tenantId
                }).select("_id");
                if (outlet) {
                    socket.join(`outlet:${String(outlet._id)}`);
                    socket.emit("outlet:joined", { outletId: String(outlet._id) });
                }
            });

            socket.on("leave:outlet", (outletId) => {
                if (outletId) socket.leave(`outlet:${String(outletId)}`);
            });
        } else if (socket.data.mode === "table_qr") {
            socket.join(`table:${socket.data.tableId}`);
        }

        socket.emit("socket:ready", socket.data);
    });

    setSocketServer(io);
    return io;
}

module.exports = { initSocketServer };
