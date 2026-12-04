const crypto = require("crypto");

function parsePagination(query = {}) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
    const skip = (page - 1) * limit;
    return { page, limit, skip };
}

function buildSlug(text) {
    const base = String(text || "tenant")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    const suffix = Math.random().toString(36).slice(2, 7);
    return `${base || "tenant"}-${suffix}`;
}

function hashToken(rawToken) {
    return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

function generateRandomToken(bytes = 32) {
    return crypto.randomBytes(bytes).toString("hex");
}

function generateOtp(digits = 6) {
    const min = 10 ** (digits - 1);
    const max = 10 ** digits - 1;
    return String(crypto.randomInt(min, max + 1));
}

function computeGstBreakup(subTotal, gstRate = 5, isInterState = false, discount = 0) {
    const taxableAmount = Math.max(0, Number(subTotal) - Number(discount || 0));
    const totalTax = Number(((taxableAmount * Number(gstRate)) / 100).toFixed(2));
    const cgst = isInterState ? 0 : Number((totalTax / 2).toFixed(2));
    const sgst = isInterState ? 0 : Number((totalTax - cgst).toFixed(2));
    const igst = isInterState ? totalTax : 0;
    const grandTotal = Number((taxableAmount + totalTax).toFixed(2));

    return { taxableAmount, gstRate: Number(gstRate), cgst, sgst, igst, totalTax, grandTotal };
}

module.exports = {
    parsePagination,
    buildSlug,
    hashToken,
    generateRandomToken,
    generateOtp,
    computeGstBreakup
};
