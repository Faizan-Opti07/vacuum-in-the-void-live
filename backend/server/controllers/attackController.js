const networkModel = require('../models/networkModel');
const { getOwnedNetwork } = require('../utils/ownership');
const { buildGraph, topologyFingerprint } = require('../engine/graphEngine');
const { runScenario } = require('../engine/attackScenarios');
const cache = require('../services/cache');
const crypto = require('crypto');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

// POST /api/networks/:networkId/attacks/dry-run
// Runs an attack on the current topology WITHOUT saving it (saving + history comes in the simulation API).
exports.dryRun = asyncHandler(async (req, res) => {
  await getOwnedNetwork(req.params.networkId, req.user.id);
  const { attack_type, attacker_device_id, target_device_id, params } = req.body;

  const topology = await networkModel.loadTopology(req.params.networkId);
  const graph = buildGraph(topology);
  if (!graph.devices.has(attacker_device_id) || !graph.devices.has(target_device_id)) {
    throw httpError(404, 'Device not found in this network');
  }

  // The engine is deterministic, so identical topology + attack = identical result: safe to cache.
  const key = 'attack:' + crypto.createHash('sha256')
    .update(topologyFingerprint(topology) + JSON.stringify({ attack_type, attacker_device_id, target_device_id, params }))
    .digest('hex');

  // Errors (e.g. lateral move from a non-compromised device) are thrown and are not cached.
  const { value, cache: state } = await cache.wrap(key, 300, async () =>
    runScenario(attack_type, graph, attacker_device_id, target_device_id, params));
  res.json({ success: true, cache: state, cache_backend: cache.backend(), data: value });
});
