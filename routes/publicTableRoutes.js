const express = require("express");
const tableFlowController = require("../controllers/tableFlowController");

const router = express.Router();

// Customer scans QR on the table -> view menu & live order status, order, view bill, pay online
router.get("/:qrToken", tableFlowController.getPublicTable);
router.post("/:qrToken/orders", tableFlowController.placePublicOrder);
router.get("/:qrToken/bill", tableFlowController.getPublicBill);
router.post("/:qrToken/pay", tableFlowController.payPublicBill);

module.exports = router;
