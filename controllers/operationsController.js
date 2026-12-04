const posService = require("../services/posService");
const hospitalityService = require("../services/hospitalityService");
const auditService = require("../services/auditService");
const Tenant = require("../models/Tenant");
const Notification = require("../models/Notification");
const Order = require("../models/Order");
const AppError = require("../utils/AppError");

const adjustStock = async (req, res, next) => {
    try {
        const item = await posService.adjustInventoryStock(
            req.tenantId,
            req.params.id,
            req.body?.delta,
            req.body?.reason,
            req.user,
            req.ip
        );
        res.status(200).json({ success: true, item });
    } catch (error) {
        next(error);
    }
};

const getLowStock = async (req, res, next) => {
    try {
        const items = await posService.getLowStockItems(req.tenantId);
        res.status(200).json({ success: true, items });
    } catch (error) {
        next(error);
    }
};

const createOrder = async (req, res, next) => {
    try {
        const order = await posService.createOrder(req.tenantId, req.body, req.user, req.ip);
        res.status(201).json({ success: true, message: "Order placed", order });
    } catch (error) {
        next(error);
    }
};

const listOrders = async (req, res, next) => {
    try {
        const data = await posService.listOrders(req.tenantId, req.query);
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

const updateOrderStatus = async (req, res, next) => {
    try {
        const order = await Order.findOneAndUpdate(
            { _id: req.params.id, tenantId: req.tenantId },
            { $set: { status: req.body?.status } },
            { returnDocument: "after", runValidators: true }
        );
        if (!order) throw new AppError("Order not found", 404);
        res.status(200).json({ success: true, order });
    } catch (error) {
        next(error);
    }
};

const generateBill = async (req, res, next) => {
    try {
        const bill = await posService.generateBill(req.tenantId, req.body, req.user, req.ip);
        res.status(201).json({ success: true, message: "Bill generated", bill });
    } catch (error) {
        next(error);
    }
};

const recordPayment = async (req, res, next) => {
    try {
        const data = await posService.recordPayment(req.tenantId, req.body, req.user, req.ip);
        res.status(201).json({ success: true, message: "Payment recorded", ...data });
    } catch (error) {
        next(error);
    }
};

const getSalesAndGstReport = async (req, res, next) => {
    try {
        const report = await posService.getSalesAndGstReport(req.tenantId, req.query);
        res.status(200).json({ success: true, ...report });
    } catch (error) {
        next(error);
    }
};

const createBooking = async (req, res, next) => {
    try {
        const booking = await hospitalityService.createBooking(
            req.tenantId,
            req.body,
            req.user,
            req.ip
        );
        res.status(201).json({ success: true, message: "Booking created", booking });
    } catch (error) {
        next(error);
    }
};

const updateBookingStatus = async (req, res, next) => {
    try {
        const data = await hospitalityService.updateBookingStatus(
            req.tenantId,
            req.params.id,
            req.body?.status,
            req.user,
            req.ip
        );
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

const reviewApproval = async (req, res, next) => {
    try {
        const approval = await hospitalityService.reviewApproval(
            req.tenantId,
            req.params.id,
            req.body?.decision,
            req.body?.reviewNote,
            req.user,
            req.ip
        );
        res.status(200).json({ success: true, approval });
    } catch (error) {
        next(error);
    }
};

const getDashboardOverview = async (req, res, next) => {
    try {
        const overview = await hospitalityService.getTenantDashboardOverview(req.tenantId);
        res.status(200).json({ success: true, overview });
    } catch (error) {
        next(error);
    }
};

const listNotifications = async (req, res, next) => {
    try {
        const data = await hospitalityService.listNotifications(
            req.tenantId,
            req.user._id,
            req.query
        );
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

const markNotificationRead = async (req, res, next) => {
    try {
        const notification = await Notification.findOneAndUpdate(
            { _id: req.params.id, tenantId: req.tenantId },
            { $set: { isRead: true, readAt: new Date() } },
            { returnDocument: "after" }
        );
        if (!notification) throw new AppError("Notification not found", 404);
        res.status(200).json({ success: true, notification });
    } catch (error) {
        next(error);
    }
};

const getTenantSettings = (req, res) => {
    res.status(200).json({ success: true, tenant: req.tenant });
};

const updateTenantSettings = async (req, res, next) => {
    try {
        const { name, gstin, stateCode, phone, billingEmail, settings } = req.body || {};
        if (name?.trim()) req.tenant.name = name.trim();
        if (gstin !== undefined) req.tenant.gstin = String(gstin).trim().toUpperCase();
        if (stateCode !== undefined) req.tenant.stateCode = String(stateCode).trim();
        if (phone !== undefined) req.tenant.phone = String(phone).trim();
        if (billingEmail !== undefined) req.tenant.billingEmail = String(billingEmail).trim().toLowerCase();
        if (settings && typeof settings === "object") {
            req.tenant.settings = { ...req.tenant.settings.toObject(), ...settings };
        }
        await req.tenant.save();
        res.status(200).json({ success: true, tenant: req.tenant });
    } catch (error) {
        next(error);
    }
};

const getTenantAuditLogs = async (req, res, next) => {
    try {
        const data = await auditService.getAuditEvents({ tenantId: req.tenantId }, req.query);
        res.status(200).json({ success: true, ...data });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    adjustStock,
    getLowStock,
    createOrder,
    listOrders,
    updateOrderStatus,
    generateBill,
    recordPayment,
    getSalesAndGstReport,
    createBooking,
    updateBookingStatus,
    reviewApproval,
    getDashboardOverview,
    listNotifications,
    markNotificationRead,
    getTenantSettings,
    updateTenantSettings,
    getTenantAuditLogs
};
