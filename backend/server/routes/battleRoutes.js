const router = require('express').Router();
const ctrl = require('../controllers/battleController');
const validate = require('../middleware/validate');
const schemas = require('../validators/battleSchemas');
const { authenticate } = require('../middleware/auth');

router.get('/battles', authenticate, ctrl.history);
router.post('/battles', authenticate, validate(schemas.save), ctrl.save);

module.exports = router;
