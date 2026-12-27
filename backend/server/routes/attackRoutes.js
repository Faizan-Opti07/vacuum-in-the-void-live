// Attack simulation (dry run). Mounted at /api in app.js
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/attackController');
const schemas = require('../validators/attackSchemas');

router.post('/networks/:networkId/attacks/dry-run', authenticate, validate(schemas.run), ctrl.dryRun);

module.exports = router;
