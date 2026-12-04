const express = require("express");
const platformAuthController = require("../controllers/platformAuthController");
const { requirePlatformAuth } = require("../middleware/platformAuth");

const router = express.Router();

router.post("/login", platformAuthController.login);
router.post("/refresh", platformAuthController.refresh);
router.post("/logout", requirePlatformAuth, platformAuthController.logout);
router.get("/me", requirePlatformAuth, platformAuthController.getMe);
router.post("/change-password", requirePlatformAuth, platformAuthController.changePassword);

module.exports = router;
