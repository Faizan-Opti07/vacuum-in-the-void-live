const networkModel = require('../models/networkModel');
const { getOwnedNetwork } = require('../utils/ownership');
const { buildGraph, bfsPath, dijkstraPath, traverse, topologyFingerprint } = require('../engine/graphEngine');
const cache = require('../services/cache');
const { pathQuery } = require('../validators/graphSchemas');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

const label = (graph, id) => {
  const d = graph.devices.get(id);
  return { device_id: id, device_name: d.device_name, device_type: d.device_type, ip_address: d.ip_address };
};

async function loadGraph(networkId) {
  const topology = await networkModel.loadTopology(networkId);
  return { topology, graph: buildGraph(topology), fingerprint: topologyFingerprint(topology) };
}

// GET /api/networks/:networkId/paths?from=<deviceId>&to=<deviceId>&weighted=true
exports.path = asyncHandler(async (req, res) => {
  await getOwnedNetwork(req.params.networkId, req.user.id);
  const parsed = pathQuery.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: 'Validation failed',
      errors: parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) });
  }
  const { from, to, weighted } = parsed.data;
  const { graph, fingerprint } = await loadGraph(req.params.networkId);
  if (!graph.devices.has(from) || !graph.devices.has(to)) throw httpError(404, 'Device not found in this network');

  const useDijkstra = weighted === 'true';
  const { value, cache: state } = await cache.wrap(`path:${fingerprint}:${from}:${to}:${weighted}`, 300, async () => {
    const r = useDijkstra ? dijkstraPath(graph, from, to) : bfsPath(graph, from, to);
    return {
      algorithm: useDijkstra ? 'DIJKSTRA (minimum cost)' : 'BFS (minimum hops)',
      found: Boolean(r),
      hops: r ? r.hops : null,
      cost: r ? r.cost : null,
      path: r ? r.path.map((id) => label(graph, id)) : [],
    };
  });
  res.json({ success: true, cache: state, cache_backend: cache.backend(), data: value });
});

// POST /api/networks/:networkId/reachability  - would this packet reach the target through all firewalls?
exports.reachability = asyncHandler(async (req, res) => {
  await getOwnedNetwork(req.params.networkId, req.user.id);
  const { source_device_id: src, target_device_id: dst, protocol, port } = req.body;
  if ((protocol === 'TCP' || protocol === 'UDP') && port === undefined) throw httpError(400, 'port is required for TCP/UDP');

  const { graph, fingerprint } = await loadGraph(req.params.networkId);
  if (!graph.devices.has(src) || !graph.devices.has(dst)) throw httpError(404, 'Device not found in this network');

  const { value, cache: state } = await cache.wrap(`reach:${fingerprint}:${src}:${dst}:${protocol}:${port ?? ''}`, 300, async () => {
    const t = traverse(graph, src, dst, { protocol, port });
    return { ...t, path: t.path.map((id) => label(graph, id)) };
  });
  res.json({ success: true, cache: state, cache_backend: cache.backend(), data: value });
});
