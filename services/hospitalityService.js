const Booking = require("../models/Booking");
const HousekeepingTask = require("../models/HousekeepingTask");
const ApprovalRequest = require("../models/ApprovalRequest");
const Notification = require("../models/Notification");
const Property = require("../models/Property");
const Outlet = require("../models/Outlet");
const User = require("../models/User");
const Order = require("../models/Order");
const Bill = require("../models/Bill");
const AuditEvent = require("../models/AuditEvent");
const AppError = require("../utils/AppError");
const { parsePagination } = require("../utils/helpers");
const { recordAudit } = require("./auditService");

async function createBooking(tenantId, payload, actor, ipAddress = "") {
    const { propertyId, guestName, guestPhone, unitNumber, checkInDate, checkOutDate } = payload || {};
    if (!propertyId || !guestName || !guestPhone || !unitNumber || !checkInDate || !checkOutDate) {
        throw new AppError(
            "propertyId, guestName, guestPhone, unitNumber, checkInDate, and checkOutDate are required",
            400
        );
    }

    const prop = await Property.findOne({ _id: propertyId, tenantId });
    if (!prop) throw new AppError("Property not found for this tenant", 404);

    const booking = await Booking.create({
        ...payload,
        tenantId,
        bookingNumber: `BKG-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
        createdBy: actor._id
    });

    await recordAudit({
        realm: "tenant",
        tenantId,
        propertyId,
        actorId: actor._id,
        actorRole: actor.role,
        action: "BOOKING_CREATED",
        resourceType: "Booking",
        resourceId: booking._id,
        details: { bookingNumber: booking.bookingNumber, unitNumber: booking.unitNumber },
        ipAddress
    });

    return booking;
}

async function updateBookingStatus(tenantId, bookingId, status, actor, ipAddress = "") {
    if (!["confirmed", "checked_in", "checked_out", "canceled"].includes(status)) {
        throw new AppError("Invalid booking status", 400);
    }

    const booking = await Booking.findOne({ _id: bookingId, tenantId });
    if (!booking) throw new AppError("Booking not found", 404);

    booking.status = status;
    await booking.save();

    // Auto-create housekeeping turnover task when guest checks out
    let housekeepingTask = null;
    if (status === "checked_out") {
        housekeepingTask = await HousekeepingTask.create({
            tenantId,
            propertyId: booking.propertyId,
            unitNumber: booking.unitNumber,
            taskType: "turnover",
            priority: "high",
            notes: `Auto turnover after checkout for ${booking.bookingNumber}`,
            createdBy: actor._id
        });
    }

    await recordAudit({
        realm: "tenant",
        tenantId,
        propertyId: booking.propertyId,
        actorId: actor._id,
        actorRole: actor.role,
        action: `BOOKING_${status.toUpperCase()}`,
        resourceType: "Booking",
        resourceId: booking._id,
        ipAddress
    });

    return { booking, housekeepingTask };
}

async function reviewApproval(tenantId, approvalId, decision, reviewNote, actor, ipAddress = "") {
    if (!["approved", "rejected"].includes(decision)) {
        throw new AppError("Decision must be approved or rejected", 400);
    }

    const request = await ApprovalRequest.findOne({ _id: approvalId, tenantId });
    if (!request) throw new AppError("Approval request not found", 404);
    if (request.status !== "pending") {
        throw new AppError("Approval request already reviewed", 400);
    }

    request.status = decision;
    request.reviewedBy = actor._id;
    request.reviewedAt = new Date();
    request.reviewNote = reviewNote || "";
    await request.save();

    await Notification.create({
        tenantId,
        recipientUserId: request.requestedBy,
        channel: "in_app",
        title: `Approval ${decision}`,
        message: `Your ${request.actionType} request was ${decision}.`
    });

    await recordAudit({
        realm: "tenant",
        tenantId,
        propertyId: request.propertyId,
        outletId: request.outletId,
        actorId: actor._id,
        actorRole: actor.role,
        action: `APPROVAL_${decision.toUpperCase()}`,
        resourceType: "Approval",
        resourceId: request._id,
        ipAddress
    });

    return request;
}

async function getTenantDashboardOverview(tenantId) {
    const [
        propertiesCount,
        outletsCount,
        staffCount,
        activeOrdersCount,
        checkedInBookingsCount,
        pendingHousekeepingCount,
        pendingApprovalsCount,
        revenueAgg,
        recentAudit
    ] = await Promise.all([
        Property.countDocuments({ tenantId }),
        Outlet.countDocuments({ tenantId }),
        User.countDocuments({ tenantId }),
        Order.countDocuments({ tenantId, status: { $in: ["placed", "preparing", "ready"] } }),
        Booking.countDocuments({ tenantId, status: "checked_in" }),
        HousekeepingTask.countDocuments({ tenantId, status: { $in: ["pending", "in_progress"] } }),
        ApprovalRequest.countDocuments({ tenantId, status: "pending" }),
        Bill.aggregate([
            { $match: { tenantId, status: { $ne: "void" } } },
            { $group: { _id: null, totalBilled: { $sum: "$grandTotal" }, totalCollected: { $sum: "$paidAmount" } } }
        ]),
        AuditEvent.find({ tenantId }).sort({ createdAt: -1 }).limit(10)
    ]);

    return {
        propertiesCount,
        outletsCount,
        staffCount,
        activeOrdersCount,
        checkedInBookingsCount,
        pendingHousekeepingCount,
        pendingApprovalsCount,
        totalBilled: revenueAgg[0]?.totalBilled || 0,
        totalCollected: revenueAgg[0]?.totalCollected || 0,
        recentAudit
    };
}

async function listNotifications(tenantId, userId, query = {}) {
    const { page, limit, skip } = parsePagination(query);
    const filter = {
        tenantId,
        $or: [{ recipientUserId: userId }, { recipientUserId: null }]
    };
    const [notifications, total] = await Promise.all([
        Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        Notification.countDocuments(filter)
    ]);
    return { notifications, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
}

module.exports = {
    createBooking,
    updateBookingStatus,
    reviewApproval,
    getTenantDashboardOverview,
    listNotifications
};
