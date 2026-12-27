const router = require('express').Router();
const ctrl = require('../controllers/expertController');
const validate = require('../middleware/validate');
const schemas = require('../validators/expertSchemas');
const { authenticate, requireRole } = require('../middleware/auth');

router.param('sessionId', ctrl.checkId);
router.param('expertId', ctrl.checkId);
router.param('version', ctrl.checkVersion);

router.get('/experts', ctrl.list);
router.get('/experts/me', authenticate, ctrl.own);
router.put('/experts/me', authenticate, validate(schemas.apply), ctrl.save);
router.delete('/experts/me', authenticate, ctrl.remove);

// The version is part of the address: an admin says yes to exactly the profile that was on the screen
router.get('/experts/requests', authenticate, requireRole('admin'), ctrl.requests);
router.post('/experts/:expertId/review/:version', authenticate, requireRole('admin'), validate(schemas.review), ctrl.review);

router.get('/experts/sessions', ctrl.sessions);
router.post('/experts/sessions', authenticate, validate(schemas.session), ctrl.createSession);
router.delete('/experts/sessions/:sessionId', authenticate, ctrl.cancelSession);
router.put('/experts/sessions/:sessionId/seat', authenticate, ctrl.takeSeat);
router.delete('/experts/sessions/:sessionId/seat', authenticate, ctrl.giveSeat);

module.exports = router;
