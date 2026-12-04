const express = require("express");
const { requirePlatformAuth, authorizePlatformRoles } = require("../middleware/platformAuth");
const { validateObjectId } = require("../middleware/validateUser");
const planController = require("../controllers/planController");

const router = express.Router();

router.get("/", planController.getPlans);
router.get("/:id", validateObjectId("id"), planController.getPlanById);
router.post("/", requirePlatformAuth, authorizePlatformRoles("platform_owner", "platform_admin", "billing_finance"), planController.createPlan);
router.put("/:id", requirePlatformAuth, authorizePlatformRoles("platform_owner", "platform_admin", "billing_finance"), validateObjectId("id"), planController.updatePlan);
router.delete("/:id", requirePlatformAuth, authorizePlatformRoles("platform_owner", "platform_admin"), validateObjectId("id"), planController.deletePlan);

module.exports = router;
