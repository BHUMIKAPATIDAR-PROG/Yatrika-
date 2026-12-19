const router = require('express').Router();
const ctrl = require('../controllers/bookingController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { schemas } = require('../utils/schemas');

router.use(protect);
router.post('/', validate(schemas.createBooking), ctrl.create);
router.get('/mine', ctrl.mine);
router.get('/:id', ctrl.get);
router.get('/:id/ticket.pdf', ctrl.ticketPdf);
router.post('/:id/cancel', validate(schemas.cancelBooking), ctrl.cancel);

module.exports = router;
