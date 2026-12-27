// Mounted at /api/engine in app.js, before the general request limit: showing the machinery must not use up the visits of a learner.
const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const { HybridRateLimitStore } = require('../services/rateLimitStore');
const { authenticate } = require('../middleware/auth');
const ctrl = require('../controllers/engineController');

router.use(rateLimit({
  windowMs: 60 * 1000, limit: 600, standardHeaders: false, legacyHeaders: false, store: new HybridRateLimitStore('engine-all'),
  message: { success: false, message: 'Too many requests, please try again in a minute.' },
}));
router.get('/status', ctrl.status);
router.get('/token', ctrl.token);
router.get('/trip', ctrl.trip);
router.post('/stop-copy', authenticate, ctrl.stopCopy); // needs a signed-in person, so no other website can do it

module.exports = router;
