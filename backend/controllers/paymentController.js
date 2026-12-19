const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const payments = require('../services/paymentService');

exports.config = (req, res) => {
  res.json({
    success: true,
    configured: env.razorpayConfigured,
    keyId: env.razorpayConfigured ? env.razorpay.keyId : null,
    demo: payments.demoPaymentsAvailable(),
  });
};

exports.createOrder = asyncHandler(async (req, res) => {
  const order = await payments.createOrder(req.user, req.body.bookingId);
  res.json({ success: true, order });
});

exports.demoPay = asyncHandler(async (req, res) => {
  const result = await payments.demoPay(req.user, req.body.bookingId, req.body.method);
  res.json({ success: true, ...result });
});

exports.verify = asyncHandler(async (req, res) => {
  const result = await payments.verifyAndConfirm(req.user, req.body);
  res.json({ success: true, ...result });
});

exports.failed = asyncHandler(async (req, res) => {
  await payments.recordFailure(req.user, req.body);
  res.json({ success: true });
});

exports.status = asyncHandler(async (req, res) => {
  const result = await payments.reconcileBooking(req.user, req.params.bookingId);
  res.json({ success: true, ...result });
});

/** Razorpay -> Yatrika. Needs the raw request body (see app.js). */
exports.webhook = asyncHandler(async (req, res) => {
  const out = await payments.handleWebhook(req.rawBody, req.headers['x-razorpay-signature']);
  res.json(out);
});
