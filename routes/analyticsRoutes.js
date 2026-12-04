const express = require("express");
const { requireAuth } = require("../middleware/authMiddleware");
const analyticsController = require("../controllers/analyticsController");

const router = express.Router();

router.use(requireAuth);
router.get("/overview", analyticsController.getOverview);

module.exports = router;
