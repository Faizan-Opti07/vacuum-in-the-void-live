const simulationService = require('../services/simulationService');
const simulationModel = require('../models/simulationModel');
const { getOwnedNetwork } = require('../utils/ownership');
const schemas = require('../validators/simulationSchemas');
const asyncHandler = require('../utils/asyncHandler');

// POST /api/networks/:networkId/simulations  -> run + save an attack
exports.run = asyncHandler(async (req, res) => {
  await getOwnedNetwork(req.params.networkId, req.user.id);
  const data = await simulationService.runAndSave(req.user.id, req.params.networkId, req.body);
  res.status(201).json({ success: true, data });
});

// GET /api/simulations?limit=20&offset=0&network_id=
exports.list = asyncHandler(async (req, res) => {
  const q = schemas.listQuery.safeParse(req.query);
  if (!q.success) {
    return res.status(400).json({ success: false, message: 'Validation failed',
      errors: q.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) });
  }
  const { total, rows } = await simulationModel.listByUser(req.user.id,
    { limit: q.data.limit, offset: q.data.offset, networkId: q.data.network_id });
  res.json({ success: true, total, count: rows.length, data: rows });
});

exports.get = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await simulationService.getDetail(req.params.simulationId, req.user.id) });
});

exports.remove = asyncHandler(async (req, res) => {
  await simulationService.getDetail(req.params.simulationId, req.user.id); // 404 if not yours
  await simulationModel.remove(req.params.simulationId);
  res.json({ success: true, message: 'Simulation deleted' });
});

// POST /api/simulations/:simulationId/what-if   body: { "changes": { ... } }  (changes are optional)
exports.whatIf = asyncHandler(async (req, res) => {
  const data = await simulationService.whatIf(req.params.simulationId, req.user.id, req.body.changes);
  res.json({ success: true, data });
});

// POST /api/networks/:networkId/reset-devices -> remediation: every device back to SECURE
exports.resetDevices = asyncHandler(async (req, res) => {
  await getOwnedNetwork(req.params.networkId, req.user.id);
  const reset = await simulationModel.resetDeviceStatuses(req.params.networkId);
  res.json({ success: true, message: `${reset} device(s) reset to SECURE`, reset });
});
