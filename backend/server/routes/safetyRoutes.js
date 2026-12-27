const router = require('express').Router();
const ctrl = require('../controllers/safetyController');
const { authenticate, requireRole } = require('../middleware/auth');

router.get('/blocks', authenticate, ctrl.blocked);
router.delete('/blocks/:userId', authenticate, ctrl.unblock);
router.get('/reports', authenticate, requireRole('admin'), ctrl.reports);

module.exports = router;
