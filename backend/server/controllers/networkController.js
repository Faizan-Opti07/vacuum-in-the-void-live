const networkModel = require('../models/networkModel');
const { getOwnedNetwork } = require('../utils/ownership');
const asyncHandler = require('../utils/asyncHandler');

const canMakeTemplate = (role) => role === 'instructor' || role === 'admin';

exports.create = asyncHandler(async (req, res) => {
  const body = { ...req.body };
  if (!canMakeTemplate(req.user.role)) body.is_template = false;
  const network = await networkModel.create(req.user.id, body);
  res.status(201).json({ success: true, data: network });
});

exports.list = asyncHandler(async (req, res) => {
  const networks = await networkModel.listByUser(req.user.id);
  res.json({ success: true, count: networks.length, data: networks });
});

exports.get = asyncHandler(async (req, res) => {
  const network = await getOwnedNetwork(req.params.networkId, req.user.id);
  res.json({ success: true, data: network });
});

// Full graph: devices + connections + services + firewall rules
exports.topology = asyncHandler(async (req, res) => {
  const network = await getOwnedNetwork(req.params.networkId, req.user.id);
  const topology = await networkModel.loadTopology(network.network_id);
  res.json({ success: true, data: { network, ...topology } });
});

exports.update = asyncHandler(async (req, res) => {
  await getOwnedNetwork(req.params.networkId, req.user.id);
  const body = { ...req.body };
  if (!canMakeTemplate(req.user.role)) delete body.is_template;
  const updated = await networkModel.update(req.params.networkId, body);
  res.json({ success: true, data: updated || (await getOwnedNetwork(req.params.networkId, req.user.id)) });
});

exports.remove = asyncHandler(async (req, res) => {
  await getOwnedNetwork(req.params.networkId, req.user.id);
  await networkModel.remove(req.params.networkId);
  res.json({ success: true, message: 'Network deleted (with its devices, links, services and rules)' });
});
