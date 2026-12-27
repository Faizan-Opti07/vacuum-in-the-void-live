// Firewall rules + packet tester. Mounted at /api in app.js
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/firewallController');
const schemas = require('../validators/firewallSchemas');

router.post('/devices/:deviceId/rules', authenticate, validate(schemas.create), ctrl.create);
router.get('/devices/:deviceId/rules', authenticate, ctrl.list);
router.put('/devices/:deviceId/rules/reorder', authenticate, validate(schemas.reorder), ctrl.reorder);
router.post('/devices/:deviceId/rules/test', authenticate, validate(schemas.test), ctrl.test);
router.put('/rules/:ruleId', authenticate, validate(schemas.update), ctrl.update);
router.delete('/rules/:ruleId', authenticate, ctrl.remove);

module.exports = router;
