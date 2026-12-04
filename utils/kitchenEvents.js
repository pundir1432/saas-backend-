const EventEmitter = require("events");

class KitchenEventBus extends EventEmitter {}

const kitchenBus = new KitchenEventBus();
kitchenBus.setMaxListeners(100);

let ioInstance = null;

function setSocketServer(io) {
    ioInstance = io;
}

function emitTenantEvent(tenantId, eventType, data = {}) {
    const payload = {
        eventType,
        timestamp: new Date().toISOString(),
        data
    };

    kitchenBus.emit(`tenant:${String(tenantId)}`, payload);

    if (ioInstance && tenantId) {
        const tenantRoom = `tenant:${String(tenantId)}`;
        ioInstance.to(tenantRoom).emit(eventType, payload);
        ioInstance.to(tenantRoom).emit("tenant:event", payload);

        if (data?.tableId) {
            const tableRoom = `table:${String(data.tableId)}`;
            ioInstance.to(tableRoom).emit(eventType, payload);
            ioInstance.to(tableRoom).emit("table:event", payload);
        }
    }
}

function emitForceLogout({ tenantId = null, userId = null, reason = "Account deactivated" }) {
    if (!ioInstance) return;

    const payload = {
        eventType: "FORCE_LOGOUT",
        forceLogout: true,
        reason,
        timestamp: new Date().toISOString()
    };

    if (userId) {
        const room = `user:${String(userId)}`;
        ioInstance.to(room).emit("FORCE_LOGOUT", payload);
        setTimeout(() => ioInstance?.in(room).disconnectSockets(true), 250);
    } else if (tenantId) {
        const room = `tenant:${String(tenantId)}`;
        ioInstance.to(room).emit("FORCE_LOGOUT", payload);
        setTimeout(() => ioInstance?.in(room).disconnectSockets(true), 250);
    }
}

function subscribeTenantEvents(tenantId, listener) {
    const channel = `tenant:${String(tenantId)}`;
    kitchenBus.on(channel, listener);
    return () => kitchenBus.off(channel, listener);
}

module.exports = {
    setSocketServer,
    emitTenantEvent,
    emitForceLogout,
    subscribeTenantEvents
};
