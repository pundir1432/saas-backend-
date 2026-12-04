const mongoose = require("mongoose");
const MenuItem = require("../models/MenuItem");
const InventoryItem = require("../models/InventoryItem");
const Order = require("../models/Order");
const Bill = require("../models/Bill");
const Payment = require("../models/Payment");
const Outlet = require("../models/Outlet");
const Table = require("../models/Table");
const AppError = require("../utils/AppError");
const { parsePagination, computeGstBreakup } = require("../utils/helpers");
const { resolveOutletId } = require("../utils/resolveRefs");
const { recordAudit } = require("./auditService");
const { emitTenantEvent } = require("../utils/kitchenEvents");

function attachTimerMetrics(orderDoc) {
    const obj = orderDoc.toObject ? orderDoc.toObject() : { ...orderDoc };
    if (obj.kitchenStartedAt && !obj.readyAt) {
        const now = Date.now();
        const startMs = new Date(obj.kitchenStartedAt).getTime();
        const expectedMs = obj.expectedReadyAt
            ? new Date(obj.expectedReadyAt).getTime()
            : startMs + (obj.prepTimeMinutes || 15) * 60000;
        const elapsedSeconds = Math.max(0, Math.floor((now - startMs) / 1000));
        const remainingSeconds = Math.floor((expectedMs - now) / 1000);
        obj.timer = {
            running: obj.status === "preparing",
            elapsedSeconds,
            remainingSeconds: Math.max(0, remainingSeconds),
            isOverdue: remainingSeconds < 0,
            overdueSeconds: remainingSeconds < 0 ? Math.abs(remainingSeconds) : 0
        };
    } else {
        obj.timer = {
            running: false,
            elapsedSeconds: obj.actualPrepSeconds || 0,
            remainingSeconds: 0,
            isOverdue: false,
            overdueSeconds: 0
        };
    }
    return obj;
}

async function adjustInventoryStock(tenantId, itemId, delta, reason, actor, ipAddress = "") {
    const numericDelta = Number(delta);
    if (!Number.isFinite(numericDelta) || numericDelta === 0) {
        throw new AppError("Non-zero numeric delta is required", 400);
    }

    const item = await InventoryItem.findOne({ _id: itemId, tenantId });
    if (!item) throw new AppError("Inventory item not found", 404);

    const nextQty = item.quantity + numericDelta;
    if (nextQty < 0) throw new AppError("Insufficient stock for adjustment", 400);

    item.quantity = nextQty;
    await item.save();

    await recordAudit({
        realm: "tenant",
        tenantId,
        propertyId: item.propertyId,
        outletId: item.outletId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "INVENTORY_ADJUSTED",
        resourceType: "Inventory",
        resourceId: item._id,
        details: { delta: numericDelta, newQuantity: nextQty, reason: reason || "" },
        ipAddress
    });

    return item;
}

async function getLowStockItems(tenantId) {
    return InventoryItem.find({
        tenantId,
        $expr: { $lte: ["$quantity", "$reorderLevel"] }
    }).sort({ quantity: 1 });
}

async function createOrder(tenantId, payload, actor = null, ipAddress = "") {
    const {
        outletId,
        tableId = null,
        tableNumber: inputTableNumber = "",
        orderType = "dine_in",
        source = "pos",
        tableOrRoom = "",
        customerName,
        customerPhone,
        items,
        discount = 0,
        sendToKitchen = true
    } = payload || {};

    if (!Array.isArray(items) || items.length === 0) {
        throw new AppError("Non-empty items array is required", 400);
    }

    let table = null;
    let resolvedOutletId =
        outletId && mongoose.Types.ObjectId.isValid(outletId) ? outletId : null;
    let fallbackTableNumber = String(inputTableNumber || tableOrRoom || "").trim();

    if (tableId) {
        if (mongoose.Types.ObjectId.isValid(tableId)) {
            table = await Table.findOne({ _id: tableId, tenantId });
            if (!table) throw new AppError("Table not found for this tenant", 404);
            resolvedOutletId = resolvedOutletId || table.outletId;
        } else {
            // Frontend passed a table code/number like "T-01" in tableId
            fallbackTableNumber = String(tableId).trim().toUpperCase();
            table = await Table.findOne({
                tenantId,
                ...(resolvedOutletId ? { outletId: resolvedOutletId } : {}),
                tableNumber: fallbackTableNumber
            });
            if (table) resolvedOutletId = resolvedOutletId || table.outletId;
        }
    } else if (fallbackTableNumber) {
        table = await Table.findOne({
            tenantId,
            ...(resolvedOutletId ? { outletId: resolvedOutletId } : {}),
            tableNumber: fallbackTableNumber.toUpperCase()
        });
        if (table) resolvedOutletId = resolvedOutletId || table.outletId;
    }

    if (!resolvedOutletId) {
        resolvedOutletId =
            actor?.outletId || (await Outlet.findOne({ tenantId }).sort({ createdAt: 1 }))?._id;
    }

    if (!resolvedOutletId) {
        throw new AppError("outletId or tableId is required", 400);
    }

    const outlet = await Outlet.findOne({ _id: resolvedOutletId, tenantId });
    if (!outlet) throw new AppError("Outlet not found for this tenant", 404);

    const resolvedItems = [];
    let subTotal = 0;
    let maxPrepTime = 0;

    for (const entry of items) {
        const qty = Math.max(1, Number(entry.quantity) || 1);
        let name = entry.name;
        const rawPrice = entry.unitPrice !== undefined ? entry.unitPrice : entry.price;
        let unitPrice = rawPrice !== undefined ? Number(rawPrice) : NaN;
        let gstRate = Number(entry.gstRate ?? outlet.settings?.gstRate ?? 5);
        let prepTimeMinutes = Number(entry.prepTimeMinutes || 15);
        const validMenuId =
            entry.menuItemId && mongoose.Types.ObjectId.isValid(entry.menuItemId)
                ? entry.menuItemId
                : null;

        let menuDoc = null;
        if (validMenuId) {
            menuDoc = await MenuItem.findOne({ _id: validMenuId, tenantId });
            if (!menuDoc) throw new AppError(`MenuItem ${entry.menuItemId} not found`, 404);
        } else if (entry.menuItemId) {
            menuDoc = await MenuItem.findOne({
                tenantId,
                externalId: String(entry.menuItemId).trim()
            });
        }

        if (menuDoc) {
            if (!menuDoc.isAvailable) {
                throw new AppError(`${menuDoc.name} is currently unavailable`, 400);
            }
            name = name || menuDoc.name;
            unitPrice = Number.isFinite(unitPrice) ? unitPrice : menuDoc.price;
            gstRate = entry.gstRate ?? menuDoc.gstRate;
            prepTimeMinutes = entry.prepTimeMinutes || menuDoc.prepTimeMinutes || 15;
        }

        if (!name || !Number.isFinite(unitPrice)) {
            throw new AppError("Each order item needs menuItemId or name + unitPrice", 400);
        }

        maxPrepTime = Math.max(maxPrepTime, prepTimeMinutes);
        subTotal += unitPrice * qty;
        resolvedItems.push({
            menuItemId: menuDoc?._id || validMenuId,
            name,
            quantity: qty,
            unitPrice,
            gstRate,
            prepTimeMinutes,
            notes: entry.notes || ""
        });
    }

    const now = new Date();
    const prepMinutes = Number(payload.prepTimeMinutes) || maxPrepTime || 15;
    const startKitchenNow = Boolean(sendToKitchen);
    const expectedReadyAt = startKitchenNow ? new Date(now.getTime() + prepMinutes * 60000) : null;
    const resolvedTableNum = table?.tableNumber || fallbackTableNumber || "";

    const order = await Order.create({
        tenantId,
        propertyId: table?.propertyId || outlet.propertyId,
        outletId: outlet._id,
        tableId: table?._id || null,
        tableNumber: resolvedTableNum,
        orderNumber: `ORD-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
        kotNumber: `KOT-${Math.floor(1000 + Math.random() * 9000)}`,
        orderType,
        source,
        tableOrRoom: resolvedTableNum,
        customerName: customerName || "Walk-in Guest",
        customerPhone: customerPhone || "",
        items: resolvedItems,
        subTotal: Number(subTotal.toFixed(2)),
        discount: Number(discount) || 0,
        status: startKitchenNow ? "preparing" : "placed",
        prepTimeMinutes: prepMinutes,
        kitchenStartedAt: startKitchenNow ? now : null,
        expectedReadyAt,
        createdBy: actor?._id || null
    });

    if (table) {
        table.status = "occupied";
        table.currentOrderId = order._id;
        await table.save();
    }

    if (actor?._id) {
        await recordAudit({
            realm: "tenant",
            tenantId,
            propertyId: outlet.propertyId,
            outletId: outlet._id,
            actorId: actor._id,
            actorRole: actor.role,
            action: startKitchenNow ? "ORDER_SENT_TO_KITCHEN_TIMER_STARTED" : "ORDER_PLACED",
            resourceType: "Order",
            resourceId: order._id,
            details: {
                orderNumber: order.orderNumber,
                kotNumber: order.kotNumber,
                tableNumber: resolvedTableNum,
                subTotal: order.subTotal
            },
            ipAddress
        });
    }

    if (startKitchenNow) {
        emitTenantEvent(tenantId, "KITCHEN_ORDER_STARTED", {
            orderId: order._id,
            orderNumber: order.orderNumber,
            kotNumber: order.kotNumber,
            tableNumber: resolvedTableNum,
            prepTimeMinutes: prepMinutes,
            kitchenStartedAt: now,
            expectedReadyAt
        });
    }

    return attachTimerMetrics(order);
}

async function generateBill(tenantId, payload, actor = null, ipAddress = "") {
    const {
        orderId,
        bookingId = null,
        subTotal,
        discount = 0,
        gstRate = 5,
        isInterState = false,
        customerName,
        customerGstin = "",
        outletId = null
    } = payload || {};

    let resolvedSubTotal = Number(subTotal);
    let resolvedDiscount = Number(discount) || 0;
    let resolvedOutletId = outletId;
    let resolvedPropertyId = null;
    let resolvedCustomerName = customerName || "Walk-in Guest";
    let linkedTableId = null;

    if (orderId) {
        const order = await Order.findOne({ _id: orderId, tenantId });
        if (!order) throw new AppError("Order not found", 404);
        resolvedSubTotal = order.subTotal;
        resolvedDiscount = payload.discount !== undefined ? Number(discount) : order.discount;
        resolvedOutletId = order.outletId;
        resolvedPropertyId = order.propertyId;
        resolvedCustomerName = customerName || order.customerName;
        linkedTableId = order.tableId;
    }

    if (!Number.isFinite(resolvedSubTotal) || resolvedSubTotal < 0) {
        throw new AppError("Valid orderId or subTotal is required", 400);
    }

    const gst = computeGstBreakup(resolvedSubTotal, gstRate, isInterState, resolvedDiscount);

    const bill = await Bill.create({
        tenantId,
        propertyId: resolvedPropertyId,
        outletId: resolvedOutletId,
        billNumber: `BILL-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
        orderId: orderId || null,
        bookingId: bookingId || null,
        customerName: resolvedCustomerName,
        customerGstin,
        subTotal: resolvedSubTotal,
        discount: resolvedDiscount,
        ...gst,
        createdBy: actor?._id || null
    });

    if (linkedTableId) {
        await Table.updateOne({ _id: linkedTableId, tenantId }, { $set: { currentBillId: bill._id } });
    }

    if (actor?._id) {
        await recordAudit({
            realm: "tenant",
            tenantId,
            propertyId: resolvedPropertyId,
            outletId: resolvedOutletId,
            actorId: actor._id,
            actorRole: actor.role,
            action: "BILL_GENERATED",
            resourceType: "Bill",
            resourceId: bill._id,
            details: { billNumber: bill.billNumber, grandTotal: bill.grandTotal },
            ipAddress
        });
    }

    return bill;
}

async function recordPayment(tenantId, payload, actor = null, ipAddress = "") {
    const { billId, amount, method, transactionRef = "" } = payload || {};
    if (!billId || !amount || !method) {
        throw new AppError("billId, amount, and method are required", 400);
    }

    const bill = await Bill.findOne({ _id: billId, tenantId });
    if (!bill) throw new AppError("Bill not found", 404);
    if (bill.status === "void") throw new AppError("Cannot pay a void bill", 400);

    const paymentAmount = Number(amount);
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
        throw new AppError("Payment amount must be positive", 400);
    }

    const payment = await Payment.create({
        tenantId,
        propertyId: bill.propertyId,
        outletId: bill.outletId,
        billId: bill._id,
        amount: paymentAmount,
        method,
        transactionRef,
        status: "captured",
        receivedBy: actor?._id || null
    });

    bill.paidAmount = Number((bill.paidAmount + paymentAmount).toFixed(2));
    bill.status = bill.paidAmount >= bill.grandTotal ? "paid" : "partial";
    await bill.save();

    if (bill.orderId && bill.status === "paid") {
        await Order.updateOne({ _id: bill.orderId, tenantId }, { $set: { status: "completed" } });
        await Table.updateOne(
            { tenantId, currentBillId: bill._id },
            { $set: { status: "available", currentOrderId: null, currentBillId: null } }
        );
    }

    if (actor?._id) {
        await recordAudit({
            realm: "tenant",
            tenantId,
            propertyId: bill.propertyId,
            outletId: bill.outletId,
            actorId: actor._id,
            actorRole: actor.role,
            action: "PAYMENT_RECORDED",
            resourceType: "Payment",
            resourceId: payment._id,
            details: { billNumber: bill.billNumber, amount: paymentAmount, method },
            ipAddress
        });
    }

    return { payment, bill };
}

async function getSalesAndGstReport(tenantId, query = {}) {
    const match = { tenantId, status: { $ne: "void" } };
    if (query.outletId) {
        const outId = await resolveOutletId(tenantId, query.outletId);
        if (outId) match.outletId = new mongoose.Types.ObjectId(outId);
    }
    if (query.from || query.to) {
        match.createdAt = {};
        if (query.from) match.createdAt.$gte = new Date(query.from);
        if (query.to) match.createdAt.$lte = new Date(query.to);
    }

    const [summary, paymentBreakdown] = await Promise.all([
        Bill.aggregate([
            { $match: match },
            {
                $group: {
                    _id: null,
                    billsCount: { $sum: 1 },
                    subTotal: { $sum: "$subTotal" },
                    discount: { $sum: "$discount" },
                    taxableAmount: { $sum: "$taxableAmount" },
                    cgst: { $sum: "$cgst" },
                    sgst: { $sum: "$sgst" },
                    igst: { $sum: "$igst" },
                    totalTax: { $sum: "$totalTax" },
                    grandTotal: { $sum: "$grandTotal" },
                    collectedAmount: { $sum: "$paidAmount" }
                }
            }
        ]),
        Payment.aggregate([
            { $match: { tenantId, status: "captured" } },
            { $group: { _id: "$method", total: { $sum: "$amount" }, count: { $sum: 1 } } }
        ])
    ]);

    return {
        salesAndGst: summary[0] || {
            billsCount: 0,
            subTotal: 0,
            discount: 0,
            taxableAmount: 0,
            cgst: 0,
            sgst: 0,
            igst: 0,
            totalTax: 0,
            grandTotal: 0,
            collectedAmount: 0
        },
        paymentBreakdown
    };
}

async function listOrders(tenantId, query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = { tenantId };
    if (query.outletId) {
        const outId = await resolveOutletId(tenantId, query.outletId);
        if (outId) filter.outletId = outId;
    }
    if (query.tableId) {
        if (mongoose.Types.ObjectId.isValid(query.tableId)) filter.tableId = query.tableId;
        else filter.tableNumber = String(query.tableId).trim().toUpperCase();
    }
    if (query.status) filter.status = query.status;

    const [rawOrders, total] = await Promise.all([
        Order.find(filter).populate("outletId", "name").sort({ createdAt: -1 }).skip(skip).limit(limit),
        Order.countDocuments(filter)
    ]);

    return {
        orders: rawOrders.map(attachTimerMetrics),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1
    };
}

module.exports = {
    attachTimerMetrics,
    adjustInventoryStock,
    getLowStockItems,
    createOrder,
    listOrders,
    generateBill,
    recordPayment,
    getSalesAndGstReport
};
