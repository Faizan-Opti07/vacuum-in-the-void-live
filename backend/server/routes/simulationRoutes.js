// Saved simulations, history, timeline, what-if. Mounted at /api in app.js
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/simulationController');
const schemas = require('../validators/simulationSchemas');

router.post('/networks/:networkId/simulations', authenticate, validate(schemas.run), ctrl.run);
router.post('/networks/:networkId/reset-devices', authenticate, ctrl.resetDevices);
router.get('/simulations', authenticate, ctrl.list);
router.get('/simulations/:simulationId', authenticate, ctrl.get);
router.delete('/simulations/:simulationId', authenticate, ctrl.remove);
router.post('/simulations/:simulationId/what-if', authenticate, validate(schemas.whatIf), ctrl.whatIf);

module.exports = router;
