// Ports / services / CVEs on devices. Mounted at /api in app.js
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/serviceController');
const schemas = require('../validators/serviceSchemas');

router.post('/devices/:deviceId/services', authenticate, validate(schemas.create), ctrl.create);
router.get('/devices/:deviceId/services', authenticate, ctrl.listByDevice);
router.put('/services/:serviceId', authenticate, validate(schemas.update), ctrl.update);
router.delete('/services/:serviceId', authenticate, ctrl.remove);

module.exports = router;
