const express = require("express");
const { requireTenantAuth, authorizeTenantRoles } = require("../middleware/tenantAuth");
const { validateObjectId } = require("../middleware/validateUser");
const { createTenantCrudHandlers } = require("../utils/crudFactory");
const auditService = require("../services/auditService");
const identityService = require("../services/identityService");
const identityController = require("../controllers/identityController");

const { Group, Property, Outlet, Device, Role, RoleAssignment, PermissionLimit, ApprovalRule } =
    identityService.Models;

const router = express.Router();
router.use(requireTenantAuth);

const mountCrud = (path, Model, resourceName, resourceType, searchFields = ["name"]) => {
    const handlers = createTenantCrudHandlers({
        Model,
        resourceName,
        resourceType,
        searchFields,
        auditService
    });
    router.get(path, handlers.list);
    router.get(`${path}/:id`, validateObjectId("id"), handlers.getById);
    router.post(path, authorizeTenantRoles("owner", "group_manager", "it_admin", "property_manager"), handlers.create);
    router.put(`${path}/:id`, authorizeTenantRoles("owner", "group_manager", "it_admin", "property_manager"), validateObjectId("id"), handlers.update);
    router.delete(`${path}/:id`, authorizeTenantRoles("owner", "it_admin"), validateObjectId("id"), handlers.remove);
};

// Hierarchy: Groups -> Properties -> Outlets
mountCrud("/groups", Group, "Group", "Group");
mountCrud("/properties", Property, "Property", "Property");
mountCrud("/outlets", Outlet, "Outlet", "Outlet");

// Devices (POS, Kiosk, TV/Ready Board, KDS)
const deviceCrud = createTenantCrudHandlers({
    Model: Device,
    resourceName: "Device",
    resourceType: "Device",
    searchFields: ["name", "deviceIdentifier"],
    auditService
});
router.get("/devices", deviceCrud.list);
router.get("/devices/:id", validateObjectId("id"), deviceCrud.getById);
router.post("/devices", authorizeTenantRoles("owner", "it_admin", "property_manager", "outlet_manager"), identityController.registerDevice);
router.put("/devices/:id", authorizeTenantRoles("owner", "it_admin", "property_manager"), validateObjectId("id"), deviceCrud.update);
router.delete("/devices/:id", authorizeTenantRoles("owner", "it_admin"), validateObjectId("id"), deviceCrud.remove);

// Roles, Assignments, Permission Limits & Approval Rules
router.get("/roles", identityController.listRoles);
mountCrud("/custom-roles", Role, "Role", "Role", ["name", "key"]);
mountCrud("/role-assignments", RoleAssignment, "RoleAssignment", "RoleAssignment", []);
mountCrud("/permission-limits", PermissionLimit, "PermissionLimit", "PermissionLimit", ["roleKey"]);
mountCrud("/approval-rules", ApprovalRule, "ApprovalRule", "ApprovalRule", ["actionType"]);

// Sessions & Security History
router.get("/sessions", identityController.listSessions);
router.delete("/sessions/:id", validateObjectId("id"), identityController.revokeSession);
router.get("/security-events", identityController.getLoginHistory);

// Support Consent Grants & Capabilities (Plan Access + Feature Flags)
router.get("/consent-grants", authorizeTenantRoles("owner", "it_admin"), identityController.listConsentGrants);
router.post("/consent-grants", authorizeTenantRoles("owner", "it_admin"), identityController.createConsentGrant);
router.patch("/consent-grants/:id/revoke", authorizeTenantRoles("owner", "it_admin"), validateObjectId("id"), identityController.revokeConsentGrant);
router.get("/capabilities", identityController.getCapabilities);

module.exports = router;
