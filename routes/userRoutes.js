const express = require("express");
const { requireTenantAuth, authorizeTenantRoles } = require("../middleware/tenantAuth");
const { validateUserId, validateUser } = require("../middleware/validateUser");
const userController = require("../controllers/userController");

const router = express.Router();
router.use(requireTenantAuth);

router.get("/", userController.getUsers);
router.get("/:id", validateUserId, userController.getUserById);
router.post(
    "/",
    authorizeTenantRoles("owner", "group_manager", "property_manager", "outlet_manager", "it_admin"),
    validateUser,
    userController.createUser
);
router.put(
    "/:id",
    authorizeTenantRoles("owner", "group_manager", "property_manager", "outlet_manager", "it_admin"),
    validateUserId,
    validateUser,
    userController.updateUser
);
router.patch(
    "/:id/status",
    authorizeTenantRoles("owner", "group_manager", "property_manager", "outlet_manager", "it_admin"),
    validateUserId,
    userController.updateUserStatus
);
router.delete(
    "/:id",
    authorizeTenantRoles("owner", "it_admin"),
    validateUserId,
    userController.deleteUser
);

module.exports = router;
