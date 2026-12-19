const router = require('express').Router();
const ctrl = require('../controllers/miscController');
const { protect, optionalAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { schemas } = require('../utils/schemas');

// coupons
router.get('/coupons', ctrl.listCoupons);
router.post('/coupons/validate', protect, validate(schemas.validateCoupon), ctrl.validate);

// reviews
router.post('/reviews', protect, validate(schemas.review), ctrl.createReview);

// support (guests may contact us too)
router.post('/support', optionalAuth, validate(schemas.support), ctrl.createSupport);
router.get('/support/mine', protect, ctrl.mySupport);
router.post('/support/:id/reply', protect, validate(schemas.supportReply), ctrl.replySupport);

// notifications
router.get('/notifications', protect, ctrl.listNotifications);
router.put('/notifications/:id/read', protect, ctrl.markRead);

// public QR ticket verification
router.get('/tickets/verify/:pnr', ctrl.verifyTicket);

module.exports = router;
