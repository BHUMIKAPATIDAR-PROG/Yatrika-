const router = require('express').Router();
const ctrl = require('../controllers/busController');
const { optionalAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { schemas } = require('../utils/schemas');

router.get('/cities', ctrl.cities);
router.get('/home', ctrl.home);
router.get('/search', validate(schemas.search, 'query'), ctrl.search);
router.get('/route-exists', ctrl.routeExists);
router.get('/schedule/:scheduleId', optionalAuth, ctrl.scheduleDetails);

module.exports = router;
