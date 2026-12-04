const express = require("express");
const { requireAuth, authorizeRoles } = require("../middleware/authMiddleware");
const activityLogController = require("../controllers/activityLogController");

const router = express.Router();

router.use(requireAuth);
router.get("/", authorizeRoles("super_admin", "owner", "admin"), activityLogController.getLogs);

module.exports = router;
