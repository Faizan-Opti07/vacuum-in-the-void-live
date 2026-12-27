// Mounted at /api/auth in app.js (public: used by the sign-up form before an account exists)
const router = require('express').Router();
const { checkAvailability } = require('../controllers/availabilityController');

router.get('/check-availability', checkAvailability);

module.exports = router;
