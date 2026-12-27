// Wallet (tokens + XP), course catalog and daily mission. Mounted at /api in app.js
const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const wallet = require('../controllers/walletController');
const mission = require('../controllers/missionController');
const schemas = require('../validators/gamificationSchemas');

router.get('/wallet', authenticate, wallet.wallet);
router.get('/courses', authenticate, wallet.courses);
router.get('/courses/:moduleId', authenticate, wallet.course);
router.post('/courses/:moduleId/unlock', authenticate, wallet.unlock);

router.get('/missions/daily', authenticate, mission.daily);
router.post('/missions/daily/tasks/:taskId/complete', authenticate, validate(schemas.completeTask), mission.completeTask);

module.exports = router;
