const analyticsService = require("../services/analyticsService");
const { buildOwnerScope } = require("../middleware/authMiddleware");

const getOverview = async (req, res, next) => {
    try {
        const scopeFilter = buildOwnerScope(req);
        const overview = await analyticsService.getOverview(scopeFilter);
        res.status(200).json({
            success: true,
            overview
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getOverview
};
