// Certificates (issue / list / revoke) and PUBLIC verification. Mounted at /api in app.js
const router = require('express').Router();
const { authenticate, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const schemas = require('../validators/certificateSchemas');
const ctrl = require('../controllers/certificateController');

// Learner
router.get('/certificates/eligibility', authenticate, ctrl.eligibility);
router.post('/certificates', authenticate, ctrl.issue);
router.post('/certificates/course', authenticate, validate(schemas.issueCourse), ctrl.issueCourse);
router.get('/certificates', authenticate, ctrl.mine);
router.post('/certificates/:certId/revoke', authenticate, requireRole('admin', 'instructor'), ctrl.revoke);

// Public (employers / interviewers): no login needed
router.get('/certificates/:certId/qr.png', ctrl.qr);
router.get('/certificates/:certId/qr.svg', ctrl.websiteQr);
router.get('/verify/public-key', ctrl.publicKey);
router.get('/verify/:certId', ctrl.verify);

module.exports = router;
