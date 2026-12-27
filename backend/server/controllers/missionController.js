const missionService = require('../services/missionService');
const asyncHandler = require('../utils/asyncHandler');

exports.daily = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await missionService.getDaily(req.user.id) });
});

exports.completeTask = asyncHandler(async (req, res) => {
  const data = await missionService.completeTask(req.user.id, req.params.taskId, req.body);
  res.json({ success: true, data });
});
