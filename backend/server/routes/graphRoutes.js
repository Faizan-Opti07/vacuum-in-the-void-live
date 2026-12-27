// Path finding + packet reachability. Mounted at /api in app.js
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/graphController');
const schemas = require('../validators/graphSchemas');

router.get('/networks/:networkId/paths', authenticate, ctrl.path);
router.post('/networks/:networkId/reachability', authenticate, validate(schemas.reachability), ctrl.reachability);

module.exports = router;
