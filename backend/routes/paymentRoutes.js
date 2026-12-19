const router = require('express').Router();
const ctrl = require('../controllers/paymentController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { schemas } = require('../utils/schemas');

router.get('/config', ctrl.config);
// Razorpay server-to-server call: authenticated by signature, not by JWT
router.post('/webhook', ctrl.webhook);

router.post('/create-order', protect, validate(schemas.createOrder), ctrl.createOrder);
router.post('/demo-pay', protect, validate(schemas.demoPay), ctrl.demoPay);
router.post('/verify', protect, validate(schemas.verifyPayment), ctrl.verify);
router.post('/failed', protect, validate(schemas.paymentFailed), ctrl.failed);
router.get('/status/:bookingId', protect, ctrl.status);

module.exports = router;
