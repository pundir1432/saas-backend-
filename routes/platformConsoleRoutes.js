const express = require("express");
const {
    requirePlatformAuth,
    authorizePlatformRoles,
    requireTenantConsent
} = require("../middleware/platformAuth");
const { validateObjectId } = require("../middleware/validateUser");
const platformConsoleController = require("../controllers/platformConsoleController");

const router = express.Router();

router.use(requirePlatformAuth);

router.get("/overview", platformConsoleController.getOverview);

// Tenants lifecycle & owner provisioning (Platform Admin Console)
router.get("/tenants", platformConsoleController.listTenants);
router.get(
    "/tenants/:tenantId",
    validateObjectId("tenantId"),
    platformConsoleController.getTenantSummary
);
router.post(
    "/tenants",
    authorizePlatformRoles("platform_owner", "platform_admin", "sales_partner_manager"),
    platformConsoleController.createTenant
);
router.patch(
    "/tenants/:tenantId/status",
    authorizePlatformRoles("platform_owner", "platform_admin", "security_compliance"),
    validateObjectId("tenantId"),
    platformConsoleController.updateTenantStatus
);

// Support access to tenant business data requires active ConsentGrant or audited break-glass
router.get(
    "/tenants/:tenantId/diagnostics",
    validateObjectId("tenantId"),
    requireTenantConsent("read:diagnostics"),
    platformConsoleController.getConsentedDiagnostics
);

// Platform billing & feature flags
router.get(
    "/billing",
    authorizePlatformRoles("platform_owner", "platform_admin", "billing_finance"),
    platformConsoleController.listBilling
);
router.get("/feature-flags", platformConsoleController.listFeatureFlags);
router.put(
    "/feature-flags",
    authorizePlatformRoles("platform_owner", "platform_admin", "developer_devops"),
    platformConsoleController.upsertFeatureFlag
);

// Platform audit & security events
router.get(
    "/audit-logs",
    authorizePlatformRoles("platform_owner", "platform_admin", "security_compliance"),
    platformConsoleController.getPlatformAuditLogs
);
router.get(
    "/security-events",
    authorizePlatformRoles("platform_owner", "platform_admin", "security_compliance"),
    platformConsoleController.getPlatformSecurityEvents
);

module.exports = router;
