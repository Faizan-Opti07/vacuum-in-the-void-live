// Device links. Mounted at /api in app.js
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/connectionController');
const schemas = require('../validators/connectionSchemas');

router.post('/networks/:networkId/connections', authenticate, validate(schemas.create), ctrl.create);
router.get('/networks/:networkId/connections', authenticate, ctrl.listByNetwork);
router.put('/connections/:connectionId', authenticate, validate(schemas.update), ctrl.update);
router.delete('/connections/:connectionId', authenticate, ctrl.remove);

module.exports = router;
