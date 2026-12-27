const connectionModel = require('../models/connectionModel');
const { getOwnedNetwork, getOwnedConnection } = require('../utils/ownership');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

exports.create = asyncHandler(async (req, res) => {
  const { networkId } = req.params;
  await getOwnedNetwork(networkId, req.user.id);
  const { source_device_id: a, target_device_id: b } = req.body;

  if (!(await connectionModel.bothDevicesInNetwork(networkId, a, b))) {
    throw httpError(400, 'Both devices must exist in this network');
  }
  if (await connectionModel.linkExists(networkId, a, b)) {
    throw httpError(409, 'These two devices are already linked');
  }
  const link = await connectionModel.create(networkId, req.body);
  res.status(201).json({ success: true, data: link });
});

exports.listByNetwork = asyncHandler(async (req, res) => {
  await getOwnedNetwork(req.params.networkId, req.user.id);
  const links = await connectionModel.listByNetwork(req.params.networkId);
  res.json({ success: true, count: links.length, data: links });
});

exports.update = asyncHandler(async (req, res) => {
  const link = await getOwnedConnection(req.params.connectionId, req.user.id);
  const updated = await connectionModel.update(link.connection_id, req.body);
  res.json({ success: true, data: updated || link });
});

exports.remove = asyncHandler(async (req, res) => {
  const link = await getOwnedConnection(req.params.connectionId, req.user.id);
  await connectionModel.remove(link.connection_id);
  res.json({ success: true, message: 'Connection deleted' });
});
