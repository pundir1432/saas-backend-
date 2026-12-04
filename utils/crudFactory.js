const mongoose = require("mongoose");
const AppError = require("./AppError");
const { parsePagination } = require("./helpers");
const { normalizeTenantRefs, resolveOutletId, resolvePropertyId } = require("./resolveRefs");

/**
 * Builds reusable tenant-isolated CRUD operations for Mongoose models.
 * Automatically scopes every query by tenantId (derived from req.tenantId)
 * and safely normalizes propertyId / outletId references.
 */
function createTenantCrudHandlers({
    Model,
    resourceName,
    searchFields = ["name"],
    populateFields = [],
    auditService = null,
    resourceType = "Settings"
}) {
    const applyPopulate = (q) => {
        for (const p of populateFields) q = q.populate(p);
        return q;
    };

    const buildFilter = async (req) => {
        const filter = { tenantId: req.tenantId };

        if (req.query.propertyId) {
            const propId = mongoose.Types.ObjectId.isValid(req.query.propertyId)
                ? req.query.propertyId
                : await resolvePropertyId(req.tenantId, req.query.propertyId, req.user);
            if (propId) filter.propertyId = propId;
        }

        if (req.query.outletId) {
            const outId = mongoose.Types.ObjectId.isValid(req.query.outletId)
                ? req.query.outletId
                : await resolveOutletId(req.tenantId, req.query.outletId, req.user);
            if (outId) filter.outletId = outId;
        }

        if (req.query.status) filter.status = req.query.status;
        if (req.query.search && req.query.search.trim() && searchFields.length) {
            const regex = { $regex: req.query.search.trim(), $options: "i" };
            filter.$or = searchFields.map((field) => ({ [field]: regex }));
        }
        return filter;
    };

    return {
        list: async (req, res, next) => {
            try {
                const { page, limit, skip } = parsePagination(req.query);
                const filter = await buildFilter(req);

                const [items, total] = await Promise.all([
                    applyPopulate(Model.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit)),
                    Model.countDocuments(filter)
                ]);

                res.status(200).json({
                    success: true,
                    items,
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit) || 1
                });
            } catch (error) {
                next(error);
            }
        },

        getById: async (req, res, next) => {
            try {
                const item = await applyPopulate(
                    Model.findOne({ _id: req.params.id, tenantId: req.tenantId })
                );
                if (!item) {
                    throw new AppError(`${resourceName} not found`, 404);
                }
                res.status(200).json({ success: true, item });
            } catch (error) {
                next(error);
            }
        },

        create: async (req, res, next) => {
            try {
                const payload = await normalizeTenantRefs(req.tenantId, req.body, req.user);

                const item = await Model.create({
                    ...payload,
                    tenantId: req.tenantId,
                    createdBy: req.user._id
                });

                if (auditService) {
                    await auditService.recordAudit({
                        realm: "tenant",
                        tenantId: req.tenantId,
                        propertyId: item.propertyId || req.user.propertyId || null,
                        outletId: item.outletId || req.user.outletId || null,
                        actorId: req.user._id,
                        actorRole: req.user.role,
                        action: `${resourceName.toUpperCase()}_CREATED`,
                        resourceType,
                        resourceId: item._id,
                        ipAddress: req.ip
                    });
                }

                res.status(201).json({
                    success: true,
                    message: `${resourceName} created successfully`,
                    item
                });
            } catch (error) {
                next(error);
            }
        },

        update: async (req, res, next) => {
            try {
                const payload = await normalizeTenantRefs(req.tenantId, req.body, req.user);

                const item = await Model.findOneAndUpdate(
                    { _id: req.params.id, tenantId: req.tenantId },
                    { $set: payload },
                    { returnDocument: "after", runValidators: true }
                );

                if (!item) {
                    throw new AppError(`${resourceName} not found`, 404);
                }

                if (auditService) {
                    await auditService.recordAudit({
                        realm: "tenant",
                        tenantId: req.tenantId,
                        propertyId: item.propertyId || req.user.propertyId || null,
                        outletId: item.outletId || req.user.outletId || null,
                        actorId: req.user._id,
                        actorRole: req.user.role,
                        action: `${resourceName.toUpperCase()}_UPDATED`,
                        resourceType,
                        resourceId: item._id,
                        ipAddress: req.ip
                    });
                }

                res.status(200).json({
                    success: true,
                    message: `${resourceName} updated successfully`,
                    item
                });
            } catch (error) {
                next(error);
            }
        },

        remove: async (req, res, next) => {
            try {
                const item = await Model.findOneAndDelete({
                    _id: req.params.id,
                    tenantId: req.tenantId
                });
                if (!item) {
                    throw new AppError(`${resourceName} not found`, 404);
                }

                if (auditService) {
                    await auditService.recordAudit({
                        realm: "tenant",
                        tenantId: req.tenantId,
                        actorId: req.user._id,
                        actorRole: req.user.role,
                        action: `${resourceName.toUpperCase()}_DELETED`,
                        resourceType,
                        resourceId: item._id,
                        ipAddress: req.ip
                    });
                }

                res.status(200).json({
                    success: true,
                    message: `${resourceName} deleted successfully`,
                    item
                });
            } catch (error) {
                next(error);
            }
        }
    };
}

module.exports = { createTenantCrudHandlers };
