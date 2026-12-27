// People a learner has blocked, and the reports from team rooms.
const safetyModel = require('../models/safetyModel');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

exports.blocked = asyncHandler(async (req, res) => res.json({ success: true, data: await safetyModel.listBlocked(req.user.id) }));

exports.unblock = asyncHandler(async (req, res) => {
  if (!(await safetyModel.unblock(req.user.id, req.params.userId))) throw httpError(404, 'You have not blocked this person');
  res.json({ success: true, data: {} });
});

exports.reports = asyncHandler(async (req, res) => res.json({ success: true, data: await safetyModel.listReports() }));
