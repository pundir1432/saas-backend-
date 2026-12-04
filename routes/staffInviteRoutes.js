const express = require("express");
const { requireTenantAuth, authorizeTenantRoles } = require("../middleware/tenantAuth");
const staffInviteController = require("../controllers/staffInviteController");

const router = express.Router();

// Public OTP verification endpoint to accept an invite and create the staff user
router.post("/verify-otp", staffInviteController.verifyInviteOtp);

// Protected invite creation & listing (Owner / Managers)
router.use(requireTenantAuth);
router.get(
    "/",
    authorizeTenantRoles("owner", "group_manager", "property_manager", "outlet_manager", "it_admin"),
    staffInviteController.listInvites
);
router.post(
    "/",
    authorizeTenantRoles("owner", "group_manager", "property_manager", "outlet_manager", "it_admin"),
    staffInviteController.createInvite
);

module.exports = router;
