const progressModel = require('../models/progressModel');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');

// PUT /api/progress : send what this device has, get back the combined result
exports.save = asyncHandler(async (req, res) => {
  const merged = await progressModel.mergeAndSave(req.user.id, req.body);
  if (!merged) throw httpError(401, 'Account no longer exists');
  res.json({ success: true, data: merged });
});

const text = (value) => (typeof value === 'string' && value ? value : undefined);

// GET /api/leaderboard (public) : the best 50 of the world, of ?country=PK or of ?country=PK&region=PK-PB
exports.leaderboard = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await progressModel.leaderboard({ country: text(req.query.country), region: text(req.query.region) }) });
});

// GET /api/leaderboard/areas (public) : countries, or with ?country=PK its regions
exports.areas = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await progressModel.areas(text(req.query.country)) });
});
