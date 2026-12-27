const router = require('express').Router();
const ctrl = require('../controllers/progressController');
const validate = require('../middleware/validate');
const schemas = require('../validators/progressSchemas');
const { authenticate } = require('../middleware/auth');

router.put('/progress', authenticate, validate(schemas.save), ctrl.save);
router.get('/leaderboard', ctrl.leaderboard);
router.get('/leaderboard/areas', ctrl.areas);

module.exports = router;
