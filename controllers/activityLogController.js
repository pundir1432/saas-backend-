const activityLogService = require("../services/activityLogService");
const { buildOwnerScope } = require("../middleware/authMiddleware");

const getLogs = async (req, res, next) => {
    try {
        const scopeFilter = buildOwnerScope(req);
        const result = await activityLogService.getActivityLogs(scopeFilter, req.query);
        res.status(200).json({
            success: true,
            ...result
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getLogs
};
