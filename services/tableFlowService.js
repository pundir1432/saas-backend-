const crypto = require("crypto");
const env = require("../config/env");
const Table = require("../models/Table");
const Outlet = require("../models/Outlet");
const Tenant = require("../models/Tenant");
const MenuItem = require("../models/MenuItem");
const Order = require("../models/Order");
const Bill = require("../models/Bill");
const Notification = require("../models/Notification");
const AppError = require("../utils/AppError");
const { generateRandomToken, parsePagination } = require("../utils/helpers");
const { resolveOutletId } = require("../utils/resolveRefs");
const { recordAudit } = require("./auditService");
const { emitTenantEvent } = require("../utils/kitchenEvents");
const posService = require("./posService");

function buildTableQrUrl(qrToken) {
    return `${env.primaryFrontendUrl.replace(/\/+$/, "")}/table/${qrToken}`;
}

async function createTable(tenantId, payload, actor, ipAddress = "") {
    const { outletId, tableNumber, name = "", area = "Main Hall", capacity = 4 } = payload || {};
    if (!tableNumber?.trim()) {
        throw new AppError("tableNumber is required", 400);
    }

    const resolvedOutletId = await resolveOutletId(tenantId, outletId, actor);
    if (!resolvedOutletId) {
        throw new AppError("outletId is required", 400);
    }

    const outlet = await Outlet.findOne({ _id: resolvedOutletId, tenantId });
    if (!outlet) throw new AppError("Outlet not found for this tenant", 404);

    const normalizedNum = tableNumber.trim().toUpperCase();
    const exists = await Table.findOne({ tenantId, outletId: outlet._id, tableNumber: normalizedNum });
    if (exists) {
        throw new AppError(`Table ${normalizedNum} already exists in this outlet`, 409);
    }

    const qrToken = generateRandomToken(12);
    const table = await Table.create({
        tenantId,
        propertyId: outlet.propertyId,
        outletId: outlet._id,
        tableNumber: normalizedNum,
        name: name.trim() || `Table ${normalizedNum}`,
        area: area.trim(),
        capacity: Number(capacity) || 4,
        qrToken,
        qrUrl: buildTableQrUrl(qrToken),
        createdBy: actor._id
    });

    await recordAudit({
        realm: "tenant",
        tenantId,
        propertyId: outlet.propertyId,
        outletId: outlet._id,
        actorId: actor._id,
        actorRole: actor.role,
        action: "TABLE_CREATED_WITH_QR",
        resourceType: "Table",
        resourceId: table._id,
        details: { tableNumber: table.tableNumber, qrUrl: table.qrUrl },
        ipAddress
    });

    return table;
}

async function listTables(tenantId, query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { tenantId };
    if (query.outletId) {
        const outId = await resolveOutletId(tenantId, query.outletId);
        if (outId) filter.outletId = outId;
    }
    if (query.status) filter.status = query.status;

    const [tables, total] = await Promise.all([
        Table.find(filter)
            .populate("outletId", "name outletType")
            .populate("currentOrderId")
            .populate("currentBillId")
            .sort({ tableNumber: 1 })
            .skip(skip)
            .limit(limit),
        Table.countDocuments(filter)
    ]);

    const enriched = tables.map((t) => {
        const obj = t.toObject();
        if (obj.currentOrderId) {
            obj.currentOrderId = posService.attachTimerMetrics(obj.currentOrderId);
        }
        return obj;
    });

    return { tables: enriched, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
}

async function regenerateTableQr(tenantId, tableId, actor) {
    const qrToken = generateRandomToken(12);
    const table = await Table.findOneAndUpdate(
        { _id: tableId, tenantId },
        { $set: { qrToken, qrUrl: buildTableQrUrl(qrToken) } },
        { returnDocument: "after" }
    );
    if (!table) throw new AppError("Table not found", 404);

    await recordAudit({
        realm: "tenant",
        tenantId,
        outletId: table.outletId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "TABLE_QR_REGENERATED",
        resourceType: "Table",
        resourceId: table._id
    });

    return table;
}

// ---------------- KITCHEN QUEUE, TIMER & READY ALARM ----------------

async function getKitchenQueue(tenantId, query = {}) {
    const filter = {
        tenantId,
        status: { $in: ["placed", "preparing", "ready"] }
    };
    if (query.outletId) {
        const outId = await resolveOutletId(tenantId, query.outletId);
        if (outId) filter.outletId = outId;
    }

    const orders = await Order.find(filter)
        .populate("outletId", "name")
        .populate("tableId", "tableNumber area")
        .sort({ kitchenStartedAt: 1, createdAt: 1 });

    return orders.map(posService.attachTimerMetrics);
}

async function startKitchenTimer(tenantId, orderId, prepTimeMinutes, actor, ipAddress = "") {
    const order = await Order.findOne({ _id: orderId, tenantId });
    if (!order) throw new AppError("Order not found", 404);
    if (["completed", "canceled"].includes(order.status)) {
        throw new AppError(`Cannot start kitchen timer for ${order.status} order`, 400);
    }

    const now = new Date();
    const prepMins = Number(prepTimeMinutes) || order.prepTimeMinutes || 15;
    order.status = "preparing";
    order.prepTimeMinutes = prepMins;
    order.kitchenStartedAt = order.kitchenStartedAt || now;
    order.expectedReadyAt = new Date(order.kitchenStartedAt.getTime() + prepMins * 60000);
    await order.save();

    await recordAudit({
        realm: "tenant",
        tenantId,
        propertyId: order.propertyId,
        outletId: order.outletId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "KITCHEN_TIMER_STARTED",
        resourceType: "Order",
        resourceId: order._id,
        details: { tableNumber: order.tableNumber, kotNumber: order.kotNumber, prepTimeMinutes: prepMins },
        ipAddress
    });

    emitTenantEvent(tenantId, "KITCHEN_ORDER_STARTED", {
        orderId: order._id,
        orderNumber: order.orderNumber,
        kotNumber: order.kotNumber,
        tableNumber: order.tableNumber,
        prepTimeMinutes: prepMins,
        kitchenStartedAt: order.kitchenStartedAt,
        expectedReadyAt: order.expectedReadyAt
    });

    return posService.attachTimerMetrics(order);
}

async function markOrderReadyAndTriggerAlarm(tenantId, orderId, actor, ipAddress = "") {
    const order = await Order.findOne({ _id: orderId, tenantId });
    if (!order) throw new AppError("Order not found", 404);
    if (["completed", "canceled"].includes(order.status)) {
        throw new AppError(`Cannot mark ${order.status} order as ready`, 400);
    }

    const now = new Date();
    const startMs = order.kitchenStartedAt
        ? new Date(order.kitchenStartedAt).getTime()
        : new Date(order.createdAt).getTime();

    order.status = "ready";
    order.readyAt = now;
    order.actualPrepSeconds = Math.max(1, Math.round((now.getTime() - startMs) / 1000));
    order.alarmTriggered = true;
    order.alarmStatus = "ringing";
    order.alarmTriggeredAt = now;
    await order.save();

    const alarmPayload = {
        orderId: order._id,
        orderNumber: order.orderNumber,
        kotNumber: order.kotNumber,
        tableId: order.tableId,
        tableNumber: order.tableNumber || order.tableOrRoom || "Takeaway",
        actualPrepSeconds: order.actualPrepSeconds,
        playAlarm: true,
        alarmStatus: "ringing",
        triggeredAt: now
    };

    await Notification.create({
        tenantId,
        recipientUserId: null,
        channel: "in_app",
        title: `ORDER READY ALARM - Table ${alarmPayload.tableNumber}`,
        message: `${order.kotNumber || order.orderNumber} is ready for pickup from Kitchen!`,
        metadata: { type: "KITCHEN_READY_ALARM", ...alarmPayload }
    });

    await recordAudit({
        realm: "tenant",
        tenantId,
        propertyId: order.propertyId,
        outletId: order.outletId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "ORDER_READY_ALARM_TRIGGERED",
        resourceType: "Order",
        resourceId: order._id,
        details: alarmPayload,
        ipAddress
    });

    emitTenantEvent(tenantId, "ORDER_READY_ALARM", alarmPayload);

    return posService.attachTimerMetrics(order);
}

async function getActiveAlarms(tenantId, query = {}) {
    const filter = { tenantId, alarmStatus: "ringing" };
    if (query.outletId) {
        const outId = await resolveOutletId(tenantId, query.outletId);
        if (outId) filter.outletId = outId;
    }

    const orders = await Order.find(filter)
        .populate("outletId", "name")
        .sort({ alarmTriggeredAt: -1 });

    return orders.map(posService.attachTimerMetrics);
}

async function acknowledgeAlarm(tenantId, orderId, markServed = false, actor, ipAddress = "") {
    const order = await Order.findOne({ _id: orderId, tenantId });
    if (!order) throw new AppError("Order not found", 404);

    order.alarmStatus = "acknowledged";
    order.alarmAcknowledgedAt = new Date();
    order.alarmAcknowledgedBy = actor._id;
    if (markServed) {
        order.status = "served";
        order.servedAt = new Date();
    }
    await order.save();

    await recordAudit({
        realm: "tenant",
        tenantId,
        propertyId: order.propertyId,
        outletId: order.outletId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "READY_ALARM_ACKNOWLEDGED",
        resourceType: "Order",
        resourceId: order._id,
        details: { tableNumber: order.tableNumber, markServed: Boolean(markServed) },
        ipAddress
    });

    emitTenantEvent(tenantId, "ALARM_ACKNOWLEDGED", {
        orderId: order._id,
        tableNumber: order.tableNumber,
        status: order.status
    });

    return posService.attachTimerMetrics(order);
}

// ---------------- PUBLIC TABLE QR SCANNER & ONLINE PAYMENT ----------------

async function resolveActiveTableByQr(qrToken) {
    const table = await Table.findOne({ qrToken }).populate("outletId", "name outletType settings");
    if (!table) throw new AppError("Invalid or expired table QR scanner", 404);

    const tenant = await Tenant.findById(table.tenantId).select("name status settings");
    if (!tenant || tenant.status !== "active") {
        throw new AppError("This restaurant/property is currently inactive", 403);
    }

    return { table, tenant };
}

async function getPublicTableSession(qrToken) {
    const { table, tenant } = await resolveActiveTableByQr(qrToken);

    const [menuItems, currentOrder, currentBill] = await Promise.all([
        MenuItem.find({
            tenantId: table.tenantId,
            isAvailable: true,
            status: "active",
            $or: [{ outletId: table.outletId._id }, { outletId: null }]
        }).sort({ category: 1, name: 1 }),
        table.currentOrderId ? Order.findById(table.currentOrderId) : null,
        table.currentBillId ? Bill.findById(table.currentBillId) : null
    ]);

    return {
        tenant: { name: tenant.name, currency: tenant.settings?.currency || "INR" },
        outlet: table.outletId,
        table: {
            _id: table._id,
            tableNumber: table.tableNumber,
            name: table.name,
            area: table.area,
            capacity: table.capacity,
            status: table.status
        },
        menuItems,
        currentOrder: currentOrder ? posService.attachTimerMetrics(currentOrder) : null,
        currentBill
    };
}

async function placePublicTableOrder(qrToken, payload, ipAddress = "") {
    const { table } = await resolveActiveTableByQr(qrToken);

    const order = await posService.createOrder(
        table.tenantId,
        {
            ...payload,
            outletId: table.outletId._id,
            tableId: table._id,
            tableNumber: table.tableNumber,
            orderType: "dine_in",
            source: "table_qr",
            sendToKitchen: true
        },
        null,
        ipAddress
    );

    await Notification.create({
        tenantId: table.tenantId,
        channel: "in_app",
        title: `New Table QR Order - ${table.tableNumber}`,
        message: `${order.kotNumber} received from Table ${table.tableNumber} scanner.`,
        metadata: { type: "TABLE_QR_ORDER", orderId: order._id, tableNumber: table.tableNumber }
    });

    return order;
}

async function createRazorpayOrderIfPossible(amountInInr, receipt) {
    if (!env.razorpayKeyId || !env.razorpayKeySecret) return null;
    try {
        const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");
        const response = await fetch("https://api.razorpay.com/v1/orders", {
            method: "POST",
            headers: {
                Authorization: `Basic ${auth}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                amount: Math.round(amountInInr * 100),
                currency: "INR",
                receipt
            })
        });
        if (!response.ok) return null;
        return await response.json();
    } catch {
        return null;
    }
}

async function getPublicTableBillAndPaymentOptions(qrToken) {
    const { table, tenant } = await resolveActiveTableByQr(qrToken);

    let bill = table.currentBillId ? await Bill.findById(table.currentBillId) : null;
    if (!bill) {
        if (!table.currentOrderId) {
            throw new AppError("No active order found on this table to pay", 404);
        }
        const order = await Order.findById(table.currentOrderId);
        if (!order || order.status === "canceled") {
            throw new AppError("No billable order found on this table", 404);
        }
        bill = await posService.generateBill(table.tenantId, {
            orderId: order._id,
            gstRate: table.outletId?.settings?.gstRate ?? tenant.settings?.defaultGstRate ?? 5
        });
    }

    const amountDue = Math.max(0, Number((bill.grandTotal - bill.paidAmount).toFixed(2)));
    const upiUri = env.merchantUpiId
        ? `upi://pay?pa=${encodeURIComponent(env.merchantUpiId)}&pn=${encodeURIComponent(
              env.merchantName || tenant.name
          )}&am=${amountDue}&cu=INR&tn=${encodeURIComponent(`Table ${table.tableNumber} ${bill.billNumber}`)}`
        : null;

    const razorpayOrder =
        amountDue > 0 ? await createRazorpayOrderIfPossible(amountDue, bill.billNumber) : null;

    return {
        tableNumber: table.tableNumber,
        bill,
        amountDue,
        paymentOptions: {
            upiUri,
            merchantUpiId: env.merchantUpiId || null,
            merchantName: env.merchantName || tenant.name,
            razorpay: env.razorpayKeyId
                ? {
                      keyId: env.razorpayKeyId,
                      amountPaise: Math.round(amountDue * 100),
                      currency: "INR",
                      orderId: razorpayOrder?.id || null
                  }
                : null
        }
    };
}

async function payPublicTableBill(qrToken, payload, ipAddress = "") {
    const { table } = await resolveActiveTableByQr(qrToken);
    const {
        billId,
        method = "upi",
        amount,
        transactionRef = "",
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature
    } = payload || {};

    const targetBillId = billId || table.currentBillId;
    if (!targetBillId) {
        throw new AppError("No active bill found for this table. Fetch /bill first.", 404);
    }

    const bill = await Bill.findOne({ _id: targetBillId, tenantId: table.tenantId });
    if (!bill) throw new AppError("Bill not found", 404);

    if (razorpay_order_id && razorpay_payment_id && razorpay_signature) {
        if (!env.razorpayKeySecret) {
            throw new AppError("Razorpay secret is not configured", 500);
        }
        const expectedSignature = crypto
            .createHmac("sha256", env.razorpayKeySecret)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest("hex");

        if (expectedSignature !== razorpay_signature) {
            throw new AppError("Invalid Razorpay payment signature", 400);
        }
    }

    const amountDue = Number((bill.grandTotal - bill.paidAmount).toFixed(2));
    const payAmount = amount !== undefined ? Number(amount) : amountDue;
    const resolvedMethod = razorpay_payment_id ? "razorpay" : method;
    const resolvedRef = razorpay_payment_id || transactionRef || `QR-${Date.now()}`;

    const result = await posService.recordPayment(
        table.tenantId,
        {
            billId: bill._id,
            amount: payAmount,
            method: resolvedMethod,
            transactionRef: resolvedRef
        },
        null,
        ipAddress
    );

    await Notification.create({
        tenantId: table.tenantId,
        channel: "in_app",
        title: `Online Payment Received - Table ${table.tableNumber}`,
        message: `INR ${payAmount} paid via ${resolvedMethod} for ${bill.billNumber}.`,
        metadata: {
            type: "TABLE_PAYMENT_CAPTURED",
            tableNumber: table.tableNumber,
            billId: bill._id,
            amount: payAmount
        }
    });

    emitTenantEvent(table.tenantId, "TABLE_PAYMENT_CAPTURED", {
        tableId: table._id,
        tableNumber: table.tableNumber,
        billId: bill._id,
        billNumber: bill.billNumber,
        amount: payAmount,
        method: resolvedMethod,
        billStatus: result.bill.status
    });

    return {
        ...result,
        tableStatus: result.bill.status === "paid" ? "available" : table.status
    };
}

module.exports = {
    createTable,
    listTables,
    regenerateTableQr,
    getKitchenQueue,
    startKitchenTimer,
    markOrderReadyAndTriggerAlarm,
    getActiveAlarms,
    acknowledgeAlarm,
    getPublicTableSession,
    placePublicTableOrder,
    getPublicTableBillAndPaymentOptions,
    payPublicTableBill
};
