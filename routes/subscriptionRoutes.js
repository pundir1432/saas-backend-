const express = require("express");
const { requireTenantAuth, authorizeTenantRoles } = require("../middleware/tenantAuth");
const { validateObjectId } = require("../middleware/validateUser");
const subscriptionController = require("../controllers/subscriptionController");

const router = express.Router();
router.use(requireTenantAuth);

router.get("/", subscriptionController.getSubscriptions);
router.get("/:id", validateObjectId("id"), subscriptionController.getSubscriptionById);
router.post("/", authorizeTenantRoles("owner", "accountant"), subscriptionController.subscribeTenant);
router.patch("/:id/cancel", authorizeTenantRoles("owner"), validateObjectId("id"), subscriptionController.cancelSubscription);

module.exports = router;
