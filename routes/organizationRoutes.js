const express = require("express");
const { requireAuth, authorizeRoles } = require("../middleware/authMiddleware");
const { validateObjectId } = require("../middleware/validateUser");
const organizationController = require("../controllers/organizationController");

const router = express.Router();

router.use(requireAuth);

router.get("/", organizationController.getOrganizations);
router.get("/:id", validateObjectId("id"), organizationController.getOrganizationById);
router.post("/", authorizeRoles("super_admin", "owner"), organizationController.createOrganization);
router.put("/:id", authorizeRoles("super_admin", "owner", "admin"), validateObjectId("id"), organizationController.updateOrganization);
router.delete("/:id", authorizeRoles("super_admin", "owner"), validateObjectId("id"), organizationController.deleteOrganization);

module.exports = router;
