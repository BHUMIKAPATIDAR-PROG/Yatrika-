const router = require('express').Router();
const ctrl = require('../controllers/seatController');
const { protect, optionalAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { schemas } = require('../utils/schemas');

router.get('/:scheduleId', optionalAuth, ctrl.map);
router.post('/lock', protect, validate(schemas.lockSeats), ctrl.lock);
router.get('/:scheduleId/my-lock', protect, ctrl.myLock);
router.delete('/:scheduleId/lock', protect, ctrl.release);

module.exports = router;
