const fs = require("fs");
const path = require("path");
const multer = require("multer");
const AppError = require("../utils/AppError");

const ALLOWED_MIME_TYPES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif"
]);

const uploadsBaseDir = process.env.VERCEL
    ? path.join("/tmp", "uploads")
    : path.join(__dirname, "..", "uploads");

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const tenantDir = path.join(uploadsBaseDir, String(req.tenantId || "common"));
        fs.mkdirSync(tenantDir, { recursive: true });
        cb(null, tenantDir);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname || ".png").toLowerCase() || ".png";
        const safeExt = [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext) ? ext : ".png";
        cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
            return cb(new AppError("Only JPG, PNG, WEBP, and GIF images are allowed", 400));
        }
        cb(null, true);
    }
});

const uploadFields = upload.fields([
    { name: "image", maxCount: 1 },
    { name: "file", maxCount: 1 }
]);

const handleOptionalImageUpload = (req, res, next) => {
    const syncImageFields = () => {
        if (req.body) {
            const img = req.body.image || req.body.imageUrl || "";
            if (img) {
                req.body.image = img;
                req.body.imageUrl = img;
            }
        }
    };

    if (!req.is("multipart/form-data")) {
        syncImageFields();
        return next();
    }

    uploadFields(req, res, (err) => {
        if (err) {
            return next(err instanceof AppError ? err : new AppError(err.message, 400));
        }

        const uploadedFile = req.files?.image?.[0] || req.files?.file?.[0] || null;
        if (uploadedFile) {
            const relativePath = `/uploads/${req.tenantId}/${uploadedFile.filename}`;
            const fullUrl = `${req.protocol}://${req.get("host")}${relativePath}`;
            req.uploadedImage = { path: relativePath, url: fullUrl, filename: uploadedFile.filename };
            req.body = req.body || {};
            req.body.image = fullUrl;
            req.body.imageUrl = fullUrl;
        } else {
            syncImageFields();
        }

        next();
    });
};

module.exports = {
    handleOptionalImageUpload
};
