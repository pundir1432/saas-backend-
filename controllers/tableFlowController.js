const tableFlowService = require("../services/tableFlowService");
const { subscribeTenantEvents } = require("../utils/kitchenEvents");

const createTable = async (req, res, next) => {
    try {
        const table = await tableFlowService.createTable(req.tenantId, req.body, req.user, req.ip);
        res.status(201).json({ success: true, message: "Table created with QR scanner", table });
    } catch (error) {
        next(error);
    }
};

const listTables = async (req, res, next) => {
    try {
        const data = await tableFlowService.listTables(req.tenantId, req.query);
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

const regenerateQr = async (req, res, next) => {
    try {
        const table = await tableFlowService.regenerateTableQr(req.tenantId, req.params.id, req.user);
        res.status(200).json({ success: true, message: "Table QR regenerated", table });
    } catch (error) {
        next(error);
    }
};

const getKitchenQueue = async (req, res, next) => {
    try {
        const orders = await tableFlowService.getKitchenQueue(req.tenantId, req.query);
        res.status(200).json({ success: true, orders });
    } catch (error) {
        next(error);
    }
};

const startKitchenTimer = async (req, res, next) => {
    try {
        const order = await tableFlowService.startKitchenTimer(
            req.tenantId,
            req.params.id,
            req.body?.prepTimeMinutes,
            req.user,
            req.ip
        );
        res.status(200).json({ success: true, message: "Kitchen timer started", order });
    } catch (error) {
        next(error);
    }
};

const markOrderReady = async (req, res, next) => {
    try {
        const order = await tableFlowService.markOrderReadyAndTriggerAlarm(
            req.tenantId,
            req.params.id,
            req.user,
            req.ip
        );
        res.status(200).json({
            success: true,
            message: `Order ready! Alarm ringing for Table ${order.tableNumber || order.orderNumber}`,
            order
        });
    } catch (error) {
        next(error);
    }
};

const getActiveAlarms = async (req, res, next) => {
    try {
        const alarms = await tableFlowService.getActiveAlarms(req.tenantId, req.query);
        res.status(200).json({ success: true, count: alarms.length, alarms });
    } catch (error) {
        next(error);
    }
};

const acknowledgeAlarm = async (req, res, next) => {
    try {
        const order = await tableFlowService.acknowledgeAlarm(
            req.tenantId,
            req.params.id,
            req.body?.markServed,
            req.user,
            req.ip
        );
        res.status(200).json({ success: true, message: "Alarm acknowledged", order });
    } catch (error) {
        next(error);
    }
};

const streamKitchenEvents = (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    res.write(`event: connected\ndata: ${JSON.stringify({ tenantId: req.tenantId })}\n\n`);

    const unsubscribe = subscribeTenantEvents(req.tenantId, (payload) => {
        res.write(`event: ${payload.eventType}\ndata: ${JSON.stringify(payload)}\n\n`);
    });

    const keepAlive = setInterval(() => {
        res.write(": keep-alive\n\n");
    }, 25000);

    req.on("close", () => {
        clearInterval(keepAlive);
        unsubscribe();
    });
};

// Public Table QR endpoints
const getPublicTable = async (req, res, next) => {
    try {
        const session = await tableFlowService.getPublicTableSession(req.params.qrToken);
        res.status(200).json({ success: true, ...session });
    } catch (error) {
        next(error);
    }
};

const placePublicOrder = async (req, res, next) => {
    try {
        const order = await tableFlowService.placePublicTableOrder(
            req.params.qrToken,
            req.body,
            req.ip
        );
        res.status(201).json({
            success: true,
            message: "Order placed and sent to kitchen! Timer started.",
            order
        });
    } catch (error) {
        next(error);
    }
};

const getPublicBill = async (req, res, next) => {
    try {
        const data = await tableFlowService.getPublicTableBillAndPaymentOptions(req.params.qrToken);
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

const payPublicBill = async (req, res, next) => {
    try {
        const data = await tableFlowService.payPublicTableBill(req.params.qrToken, req.body, req.ip);
        res.status(201).json({
            success: true,
            message: "Online payment completed successfully",
            ...data
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createTable,
    listTables,
    regenerateQr,
    getKitchenQueue,
    startKitchenTimer,
    markOrderReady,
    getActiveAlarms,
    acknowledgeAlarm,
    streamKitchenEvents,
    getPublicTable,
    placePublicOrder,
    getPublicBill,
    payPublicBill
};
