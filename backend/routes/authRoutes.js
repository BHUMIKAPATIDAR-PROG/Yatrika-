const router = require('express').Router();
const ctrl = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { schemas, z } = require('../utils/schemas');

router.post('/register', validate(schemas.register), ctrl.register);
router.post('/login', validate(schemas.login), ctrl.login);
router.post('/forgot-password', validate(schemas.forgot), ctrl.forgotPassword);
router.post('/reset-password/:token', validate(schemas.reset), ctrl.resetPassword);

router.use(protect);
router.get('/me', ctrl.me);
router.put('/profile', validate(schemas.updateProfile), ctrl.updateProfile);
router.put('/change-password', validate(schemas.changePassword), ctrl.changePassword);
router.post('/passengers', validate(schemas.savedPassenger), ctrl.addPassenger);
router.put('/passengers/:id', validate(schemas.savedPassenger), ctrl.updatePassenger);
router.delete('/passengers/:id', ctrl.deletePassenger);
router.delete('/account', validate(schemas.deleteAccount), ctrl.deleteAccount);

module.exports = router;
// keep z referenced for editors that tree-shake unused imports
void z;
