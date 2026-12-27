const router = require('express').Router();
const ctrl = require('../controllers/rekoController');
const validate = require('../middleware/validate');
const schemas = require('../validators/rekoSchemas');
const asyncHandler = require('../utils/asyncHandler');
const { rekoLimiter } = require('../middleware/rateLimiter');

// Open to guests, so it has its own limit: the free AI quota is shared by everyone.
router.post('/reko', rekoLimiter, validate(schemas.ask), asyncHandler(ctrl.ask));

module.exports = router;
