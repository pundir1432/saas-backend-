const express = require("express");
const { requireTenantAuth, authorizeTenantRoles } = require("../middleware/tenantAuth");
const { validateObjectId } = require("../middleware/validateUser");
const { handleOptionalImageUpload } = require("../middleware/uploadMiddleware");
const { createTenantCrudHandlers } = require("../utils/crudFactory");
const auditService = require("../services/auditService");
const operationsController = require("../controllers/operationsController");
const tableFlowController = require("../controllers/tableFlowController");

const Table = require("../models/Table");
const MenuItem = require("../models/MenuItem");
const InventoryItem = require("../models/InventoryItem");
const Bill = require("../models/Bill");
const Payment = require("../models/Payment");
const Booking = require("../models/Booking");
const HousekeepingTask = require("../models/HousekeepingTask");
const ApprovalRequest = require("../models/ApprovalRequest");
const Integration = require("../models/Integration");

const router = express.Router();
router.use(requireTenantAuth);

// Dashboard
router.get("/dashboard/overview", operationsController.getDashboardOverview);

// Image Upload (multipart/form-data with field "image" or "file")
router.post("/uploads/image", handleOptionalImageUpload, (req, res) => {
    if (!req.uploadedImage) {
        return res.status(400).json({ success: false, message: "Image file is required" });
    }
    res.status(201).json({
        success: true,
        image: req.uploadedImage.url,
        imageUrl: req.uploadedImage.url,
        path: req.uploadedImage.path
    });
});

// Menu
const menuCrud = createTenantCrudHandlers({
    Model: MenuItem,
    resourceName: "MenuItem",
    resourceType: "Menu",
    searchFields: ["name", "category"],
    auditService
});
router.get("/menu", menuCrud.list);
router.get("/menu/:id", validateObjectId("id"), menuCrud.getById);
router.post("/menu", authorizeTenantRoles("owner", "property_manager", "outlet_manager"), handleOptionalImageUpload, menuCrud.create);
router.put("/menu/:id", authorizeTenantRoles("owner", "property_manager", "outlet_manager"), validateObjectId("id"), handleOptionalImageUpload, menuCrud.update);
router.delete("/menu/:id", authorizeTenantRoles("owner", "property_manager", "outlet_manager"), validateObjectId("id"), menuCrud.remove);

// Inventory
const invCrud = createTenantCrudHandlers({
    Model: InventoryItem,
    resourceName: "InventoryItem",
    resourceType: "Inventory",
    searchFields: ["name", "sku", "category"],
    auditService
});
router.get("/inventory/low-stock", operationsController.getLowStock);
router.get("/inventory", invCrud.list);
router.get("/inventory/:id", validateObjectId("id"), invCrud.getById);
router.post("/inventory", authorizeTenantRoles("owner", "property_manager", "outlet_manager", "kitchen"), invCrud.create);
router.put("/inventory/:id", authorizeTenantRoles("owner", "property_manager", "outlet_manager"), validateObjectId("id"), invCrud.update);
router.patch("/inventory/:id/adjust", validateObjectId("id"), operationsController.adjustStock);
router.delete("/inventory/:id", authorizeTenantRoles("owner", "property_manager"), validateObjectId("id"), invCrud.remove);

// Tables & QR Scanners
const tableCrud = createTenantCrudHandlers({
    Model: Table,
    resourceName: "Table",
    resourceType: "Table",
    searchFields: ["tableNumber", "name", "area"],
    auditService
});
router.get("/tables", tableFlowController.listTables);
router.get("/tables/:id", validateObjectId("id"), tableCrud.getById);
router.post("/tables", authorizeTenantRoles("owner", "property_manager", "outlet_manager"), tableFlowController.createTable);
router.patch("/tables/:id/regenerate-qr", authorizeTenantRoles("owner", "property_manager", "outlet_manager"), validateObjectId("id"), tableFlowController.regenerateQr);
router.put("/tables/:id", authorizeTenantRoles("owner", "property_manager", "outlet_manager"), validateObjectId("id"), tableCrud.update);
router.delete("/tables/:id", authorizeTenantRoles("owner", "property_manager"), validateObjectId("id"), tableCrud.remove);

// Kitchen Display, Timer & Ready Alarm
router.get("/kitchen/queue", tableFlowController.getKitchenQueue);
router.get("/kitchen/alarms", tableFlowController.getActiveAlarms);
router.get("/kitchen/stream", tableFlowController.streamKitchenEvents);
router.patch("/kitchen/alarms/:id/acknowledge", validateObjectId("id"), tableFlowController.acknowledgeAlarm);

// Orders
router.get("/orders", operationsController.listOrders);
router.post("/orders", operationsController.createOrder);
router.patch("/orders/:id/kitchen-start", validateObjectId("id"), tableFlowController.startKitchenTimer);
router.patch("/orders/:id/ready", validateObjectId("id"), tableFlowController.markOrderReady);
router.patch("/orders/:id/status", validateObjectId("id"), operationsController.updateOrderStatus);

// Bills & GST
const billCrud = createTenantCrudHandlers({
    Model: Bill,
    resourceName: "Bill",
    resourceType: "Bill",
    searchFields: ["billNumber", "customerName"],
    auditService
});
router.get("/bills", billCrud.list);
router.get("/bills/:id", validateObjectId("id"), billCrud.getById);
router.post("/bills", operationsController.generateBill);

// Payments
const paymentCrud = createTenantCrudHandlers({
    Model: Payment,
    resourceName: "Payment",
    resourceType: "Payment",
    searchFields: ["transactionRef", "method"],
    auditService
});
router.get("/payments", paymentCrud.list);
router.post("/payments", operationsController.recordPayment);

// Reports & GST
router.get("/reports/sales-gst", operationsController.getSalesAndGstReport);

// Bookings
const bookingCrud = createTenantCrudHandlers({
    Model: Booking,
    resourceName: "Booking",
    resourceType: "Booking",
    searchFields: ["bookingNumber", "guestName", "guestPhone", "unitNumber"],
    auditService
});
router.get("/bookings", bookingCrud.list);
router.get("/bookings/:id", validateObjectId("id"), bookingCrud.getById);
router.post("/bookings", operationsController.createBooking);
router.patch("/bookings/:id/status", validateObjectId("id"), operationsController.updateBookingStatus);

// Housekeeping
const hkCrud = createTenantCrudHandlers({
    Model: HousekeepingTask,
    resourceName: "HousekeepingTask",
    resourceType: "Housekeeping",
    searchFields: ["unitNumber", "taskType"],
    auditService
});
router.get("/housekeeping", hkCrud.list);
router.post("/housekeeping", hkCrud.create);
router.put("/housekeeping/:id", validateObjectId("id"), hkCrud.update);
router.delete("/housekeeping/:id", validateObjectId("id"), hkCrud.remove);

// Approvals
const approvalCrud = createTenantCrudHandlers({
    Model: ApprovalRequest,
    resourceName: "ApprovalRequest",
    resourceType: "Approval",
    searchFields: ["actionType", "reason"],
    auditService
});
router.get("/approvals", approvalCrud.list);
router.post("/approvals", approvalCrud.create);
router.patch(
    "/approvals/:id/review",
    authorizeTenantRoles("owner", "group_manager", "property_manager", "outlet_manager"),
    validateObjectId("id"),
    operationsController.reviewApproval
);

// Notifications
router.get("/notifications", operationsController.listNotifications);
router.patch("/notifications/:id/read", validateObjectId("id"), operationsController.markNotificationRead);

// Integrations
const integrationCrud = createTenantCrudHandlers({
    Model: Integration,
    resourceName: "Integration",
    resourceType: "Integration",
    searchFields: ["name", "provider"],
    auditService
});
router.get("/integrations", authorizeTenantRoles("owner", "it_admin"), integrationCrud.list);
router.post("/integrations", authorizeTenantRoles("owner", "it_admin"), integrationCrud.create);
router.put("/integrations/:id", authorizeTenantRoles("owner", "it_admin"), validateObjectId("id"), integrationCrud.update);
router.delete("/integrations/:id", authorizeTenantRoles("owner", "it_admin"), validateObjectId("id"), integrationCrud.remove);

// Settings & Audit
router.get("/settings", operationsController.getTenantSettings);
router.put("/settings", authorizeTenantRoles("owner", "it_admin", "accountant"), operationsController.updateTenantSettings);
router.get("/audit", authorizeTenantRoles("owner", "group_manager", "accountant", "external_auditor", "it_admin"), operationsController.getTenantAuditLogs);

module.exports = router;
