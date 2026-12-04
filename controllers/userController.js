const userService = require("../services/userService");

const getUsers = async (req, res, next) => {
    try {
        const result = await userService.getAllUsers(req.tenantId, req.query);
        res.status(200).json({ success: true, ...result });
    } catch (error) {
        next(error);
    }
};

const getUserById = async (req, res, next) => {
    try {
        const user = await userService.getUserById(req.params.id, req.tenantId);
        res.status(200).json({ success: true, user });
    } catch (error) {
        next(error);
    }
};

const createUser = async (req, res, next) => {
    try {
        const user = await userService.createUser(req.tenantId, req.body, req.user, req.ip);
        res.status(201).json({ success: true, message: "User created successfully", user });
    } catch (error) {
        next(error);
    }
};

const updateUser = async (req, res, next) => {
    try {
        const user = await userService.updateUser(
            req.params.id,
            req.tenantId,
            req.body,
            req.user,
            req.ip
        );
        res.status(200).json({ success: true, message: "User updated successfully", user });
    } catch (error) {
        next(error);
    }
};

const updateUserStatus = async (req, res, next) => {
    try {
        const user = await userService.updateUserStatus(
            req.params.id,
            req.tenantId,
            req.body?.status,
            req.user,
            req.ip
        );
        res.status(200).json({ success: true, message: "User status updated", user });
    } catch (error) {
        next(error);
    }
};

const deleteUser = async (req, res, next) => {
    try {
        const user = await userService.deleteUser(req.params.id, req.tenantId, req.user, req.ip);
        res.status(200).json({ success: true, message: "User deleted successfully", user });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getUsers,
    getUserById,
    createUser,
    updateUser,
    updateUserStatus,
    deleteUser
};
