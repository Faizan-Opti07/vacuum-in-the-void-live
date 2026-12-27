const { filter, userKey, emailKey } = require('../services/bloomFilter');
const userModel = require('../models/userModel');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');

// GET /api/auth/check-availability?username=abdullah&email=a@test.com
// Bloom filter first: "definitely new" is answered WITHOUT touching the database.
async function check(value, makeKey, dbLookup) {
  if (!(await filter.has(makeKey(value)))) {
    return { value, available: true, checked_database: false, note: 'Bloom filter: definitely not registered' };
  }
  const exists = Boolean(await dbLookup(value)); // "maybe" -> ask the database
  return {
    value, available: !exists, checked_database: true,
    note: exists ? 'Already registered' : 'Bloom filter false positive: database says it is free',
  };
}

exports.checkAvailability = asyncHandler(async (req, res) => {
  const username = typeof req.query.username === 'string' ? req.query.username.trim() : '';
  const email = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
  if (!username && !email) throw httpError(400, 'Provide ?username= and/or ?email=');

  const data = {};
  if (username) data.username = await check(username, userKey, userModel.findByUsername);
  if (email) data.email = await check(email, emailKey, userModel.findByEmail);
  res.json({ success: true, data, bloom: await filter.stats() });
});
