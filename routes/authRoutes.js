const express = require("express");
const authController = require("../controllers/authController");
const { requireTenantAuth } = require("../middleware/tenantAuth");

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/refresh", authController.refresh);
router.post("/forgot-password", authController.forgotPassword);
router.post("/reset-password", authController.resetPassword);
router.post("/verify-email", authController.verifyEmail);

router.get("/me", requireTenantAuth, authController.getMe);
router.post("/logout", requireTenantAuth, authController.logout);
router.post("/logout-all", requireTenantAuth, authController.logoutAll);
router.post("/change-password", requireTenantAuth, authController.changePassword);
router.patch("/mfa", requireTenantAuth, authController.updateMfa);

module.exports = router;
