const router = require('express').Router();
const ctrl = require('../controllers/authController');
const account = require('../controllers/accountController');
const validate = require('../middleware/validate');
const schemas = require('../validators/authSchemas');
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');

router.post('/register', authLimiter, validate(schemas.register), ctrl.register);
router.post('/login', authLimiter, validate(schemas.login), ctrl.login);
router.get('/me', authenticate, ctrl.me);

// Account settings and recovery
router.post('/recover', authLimiter, validate(schemas.recover), account.recover);
router.post('/logout', account.logout);
router.patch('/me', authenticate, validate(schemas.updateMe), account.update);
router.post('/password', authLimiter, authenticate, validate(schemas.changePassword), account.changePassword);
router.post('/recovery-code', authLimiter, authenticate, validate(schemas.confirmPassword), account.newRecoveryCode);
router.delete('/me', authLimiter, authenticate, validate(schemas.confirmPassword), account.remove);

module.exports = router;
