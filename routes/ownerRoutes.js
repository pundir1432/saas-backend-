const express = require("express");
const { requireAuth, authorizeRoles } = require("../middleware/authMiddleware");
const { validateObjectId } = require("../middleware/validateUser");
const ownerController = require("../controllers/ownerController");

const router = express.Router();

// Strictly Super Admin only
router.use(requireAuth, authorizeRoles("super_admin"));

router.get("/", ownerController.getOwners);
router.get("/:id", validateObjectId("id"), ownerController.getOwnerById);
router.post("/", ownerController.createOwner);
router.put("/:id", validateObjectId("id"), ownerController.updateOwner);
router.patch("/:id/status", validateObjectId("id"), ownerController.updateOwnerStatus);
router.delete("/:id", validateObjectId("id"), ownerController.deleteOwner);

module.exports = router;
