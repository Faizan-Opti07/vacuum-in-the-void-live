// Security score + recommendations. Mounted at /api in app.js
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const ctrl = require('../controllers/scoreController');

router.post('/networks/:networkId/security-score', authenticate, ctrl.calculate);
router.get('/networks/:networkId/recommendations', authenticate, ctrl.recommendations);

module.exports = router;
