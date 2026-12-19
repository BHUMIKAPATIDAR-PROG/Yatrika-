const router = require('express').Router();
const ctrl = require('../controllers/adminController');
const { protect, adminOnly } = require('../middleware/auth');
const upload = require('../middleware/upload');
const validate = require('../middleware/validate');
const { schemas } = require('../utils/schemas');

router.use(protect, adminOnly);

router.get('/dashboard', ctrl.dashboard);
router.get('/reports', ctrl.report);

router.route('/cities').get(ctrl.listCities).post(ctrl.createCity);
router.route('/cities/:id').put(ctrl.updateCity).delete(ctrl.deleteCity);

router.route('/routes').get(ctrl.listRoutes).post(ctrl.createRoute);
router.route('/routes/:id').put(ctrl.updateRoute).delete(ctrl.deleteRoute);

router.route('/buses').get(ctrl.listBuses).post(ctrl.createBus);
router.route('/buses/:id').get(ctrl.getBus).put(ctrl.updateBus).delete(ctrl.deleteBus);
router.post('/buses/:id/photos', upload.array('photos', 6), ctrl.uploadBusPhotos);
router.delete('/buses/:id/photos/:photoId', ctrl.deleteBusPhoto);

router.get('/schedules', ctrl.listSchedules);
router.post('/schedules/generate', ctrl.generateSchedules);
router.put('/schedules/:id', ctrl.updateSchedule);

router.get('/bookings', ctrl.listBookings);
router.get('/bookings/:id', ctrl.getBooking);
router.post('/bookings/:id/cancel', ctrl.cancelBooking);
router.post('/tickets/:pnr/board', ctrl.boardPassenger);

router.get('/payments', ctrl.listPayments);
router.get('/refunds', ctrl.listRefunds);
router.post('/refunds/:id/retry', ctrl.retryRefund);
router.post('/refunds/:id/mark-processed', ctrl.markRefundProcessed);

router.route('/coupons').get(ctrl.listCoupons).post(ctrl.createCoupon);
router.route('/coupons/:id').put(ctrl.updateCoupon).delete(ctrl.deleteCoupon);

router.get('/reviews', ctrl.listReviews);
router.route('/reviews/:id').put(ctrl.updateReview).delete(ctrl.deleteReview);

router.get('/support', ctrl.listSupport);
router.post('/support/:id/reply', validate(schemas.supportReply), ctrl.replySupport);
router.put('/support/:id', ctrl.updateSupport);

router.get('/users', ctrl.listUsers);
router.put('/users/:id/block', ctrl.setUserBlocked);

module.exports = router;
