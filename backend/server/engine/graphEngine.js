// Graph engine: builds the network graph, finds paths (BFS / Dijkstra) and walks packets
// through firewalls. Pure logic: no database, no Express.
const crypto = require('crypto');
const { evaluatePacket } = require('./firewallEvaluator');

// Only routers and firewalls forward traffic. PCs, servers and databases are end hosts.
const TRANSIT_TYPES = new Set(['ROUTER', 'FIREWALL']);

function buildGraph(topology) {
  const devices = new Map(topology.devices.map((d) => [d.device_id, d]));
  const adj = new Map([...devices.keys()].map((id) => [id, []]));

  for (const c of topology.connections) {
    if (!c.is_active) continue;
    if (!devices.has(c.source_device_id) || !devices.has(c.target_device_id)) continue;
    const cost = Number.isFinite(c.cost_metric) ? c.cost_metric : 1;
    adj.get(c.source_device_id).push({ to: c.target_device_id, cost, connection_id: c.connection_id });
    adj.get(c.target_device_id).push({ to: c.source_device_id, cost, connection_id: c.connection_id });
  }

  const rulesByDevice = new Map();
  for (const r of [...topology.firewall_rules].sort((a, b) => a.priority - b.priority)) {
    if (!rulesByDevice.has(r.device_id)) rulesByDevice.set(r.device_id, []);
    rulesByDevice.get(r.device_id).push(r);
  }
  const servicesByDevice = new Map();
  for (const s of [...topology.services].sort((a, b) => a.port_number - b.port_number)) {
    if (!servicesByDevice.has(s.device_id)) servicesByDevice.set(s.device_id, []);
    servicesByDevice.get(s.device_id).push(s);
  }
  return { devices, adj, rulesByDevice, servicesByDevice };
}

const canTransit = (graph, id) => TRANSIT_TYPES.has(graph.devices.get(id).device_type);

function pathCost(graph, path) {
  let total = 0;
  for (let i = 0; i < path.length - 1; i += 1) {
    const edges = graph.adj.get(path[i]).filter((e) => e.to === path[i + 1]);
    total += Math.min(...edges.map((e) => e.cost));
  }
  return total;
}

function rebuild(prev, src, dst) {
  const path = [dst];
  while (path[0] !== src) path.unshift(prev.get(path[0]));
  return path;
}

// Minimum HOP count (unweighted)
function bfsPath(graph, src, dst) {
  if (!graph.devices.has(src) || !graph.devices.has(dst)) return null;
  if (src === dst) return { path: [src], hops: 0, cost: 0 };
  const prev = new Map([[src, null]]);
  const queue = [src];
  while (queue.length) {
    const cur = queue.shift();
    if (cur !== src && !canTransit(graph, cur)) continue; // end hosts do not forward
    for (const { to } of graph.adj.get(cur)) {
      if (prev.has(to)) continue;
      prev.set(to, cur);
      if (to === dst) {
        const path = rebuild(prev, src, dst);
        return { path, hops: path.length - 1, cost: pathCost(graph, path) };
      }
      queue.push(to);
    }
  }
  return null;
}

// Minimum total COST (cost_metric of each link)
function dijkstraPath(graph, src, dst) {
  if (!graph.devices.has(src) || !graph.devices.has(dst)) return null;
  if (src === dst) return { path: [src], hops: 0, cost: 0 };
  const dist = new Map([[src, 0]]);
  const prev = new Map();
  const done = new Set();
  for (;;) {
    let cur = null;
    let best = Infinity;
    for (const [id, d] of dist) {
      if (!done.has(id) && d < best) { best = d; cur = id; }
    }
    if (cur === null) return null;
    if (cur === dst) break;
    done.add(cur);
    if (cur !== src && !canTransit(graph, cur)) continue;
    for (const e of graph.adj.get(cur)) {
      const nd = best + e.cost;
      if (!dist.has(e.to) || nd < dist.get(e.to)) { dist.set(e.to, nd); prev.set(e.to, cur); }
    }
  }
  const path = rebuild(prev, src, dst);
  return { path, hops: path.length - 1, cost: dist.get(dst) };
}

// Shortest path first, then other loop-free routes (so an attacker can use a backdoor route)
function candidatePaths(graph, src, dst, { weighted = true, maxPaths = 50, maxDepth = 12 } = {}) {
  const primary = weighted ? dijkstraPath(graph, src, dst) : bfsPath(graph, src, dst);
  if (!primary) return [];
  const found = [];
  const seen = new Set();
  const add = (p) => {
    const k = p.join('>');
    if (seen.has(k)) return;
    seen.add(k);
    found.push({ path: p, hops: p.length - 1, cost: pathCost(graph, p) });
  };
  add(primary.path);
  if (src !== dst) {
    const visited = new Set([src]);
    const stack = [src];
    const dfs = (cur) => {
      if (found.length >= maxPaths || stack.length > maxDepth) return;
      for (const e of graph.adj.get(cur)) {
        if (visited.has(e.to)) continue;
        if (e.to === dst) { add([...stack, dst]); if (found.length >= maxPaths) return; continue; }
        if (!canTransit(graph, e.to)) continue;
        visited.add(e.to); stack.push(e.to);
        dfs(e.to);
        stack.pop(); visited.delete(e.to);
      }
    };
    dfs(src);
  }
  found.sort((a, b) =>
    weighted ? a.cost - b.cost || a.hops - b.hops : a.hops - b.hops || a.cost - b.cost
  );
  return found;
}

const portText = (p) => (p.port ? `${p.protocol}/${p.port}` : p.protocol);

// Walk one packet along one path; every FIREWALL on the way applies its rules
function inspectPath(graph, path, packet) {
  const steps = [];
  const dstDev = graph.devices.get(path[path.length - 1]);
  for (let i = 0; i < path.length; i += 1) {
    const dev = graph.devices.get(path[i]);
    const base = { device_id: dev.device_id, device_name: dev.device_name };
    if (i === 0) {
      steps.push({ ...base, action_taken: 'FORWARDED',
        details: `${dev.device_name} (${dev.ip_address}) sends ${portText(packet)} packet toward ${dstDev.device_name} (${dstDev.ip_address})` });
    } else if (i === path.length - 1) {
      steps.push({ ...base, action_taken: 'INSPECTED',
        details: `Packet arrives at ${dev.device_name} (${dev.ip_address})` });
    } else if (dev.device_type === 'FIREWALL') {
      const v = evaluatePacket(graph.rulesByDevice.get(dev.device_id) || [], packet);
      if (v.verdict === 'BLOCKED') {
        steps.push({ ...base, action_taken: 'BLOCKED', details: `Firewall ${dev.device_name} DROPPED the packet: ${v.message}` });
        return {
          allowed: false,
          steps,
          blocked_at: {
            device_id: dev.device_id, device_name: dev.device_name,
            rule_priority: v.matched_rule ? v.matched_rule.priority : null,
            default_applied: v.default_applied, message: v.message,
          },
        };
      }
      steps.push({ ...base, action_taken: 'INSPECTED', details: `Firewall ${dev.device_name}: ${v.message}` });
    } else {
      steps.push({ ...base, action_taken: 'FORWARDED', details: `${dev.device_type} ${dev.device_name} forwards the packet` });
    }
  }
  return { allowed: true, steps, blocked_at: null };
}

/**
 * Stage 1 of the attack model: can this packet get from source to target?
 * packet = { protocol: 'TCP'|'UDP'|'ICMP', port?: number }
 * Tries the cheapest route first, then alternatives. Reachable if ANY route passes every firewall.
 */
function traverse(graph, srcId, dstId, packet, { weighted = true } = {}) {
  const src = graph.devices.get(srcId);
  const dst = graph.devices.get(dstId);
  const pkt = { source_ip: src.ip_address, destination_ip: dst.ip_address,
    protocol: packet.protocol || 'TCP', port: packet.port ?? null };

  const candidates = candidatePaths(graph, srcId, dstId, { weighted });
  if (!candidates.length) {
    return {
      reachable: false, reason: 'NO_ROUTE', path: [], hops: 0, cost: 0, via_alternate: false,
      candidates_checked: 0, blocked_at: null, packet: pkt,
      steps: [{ device_id: src.device_id, device_name: src.device_name, action_taken: 'BLOCKED',
        details: `No route from ${src.device_name} to ${dst.device_name} (traffic can only transit ROUTER/FIREWALL devices over active links)` }],
    };
  }
  let first = null;
  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    const r = inspectPath(graph, c.path, pkt);
    if (i === 0) first = { c, r };
    if (r.allowed) {
      return { reachable: true, reason: null, path: c.path, hops: c.hops, cost: c.cost, via_alternate: i > 0,
        candidates_checked: i + 1, blocked_at: null, steps: r.steps, packet: pkt };
    }
  }
  return { reachable: false, reason: 'FIREWALL_BLOCK', path: first.c.path, hops: first.c.hops, cost: first.c.cost,
    via_alternate: false, candidates_checked: candidates.length, blocked_at: first.r.blocked_at,
    steps: first.r.steps, packet: pkt };
}

// Stable hash of a topology: same network state => same fingerprint (used as cache key)
function topologyFingerprint(topology) {
  const sorted = (arr, key) => [...arr].sort((a, b) => String(a[key]).localeCompare(String(b[key])));
  const canon = {
    devices: sorted(topology.devices, 'device_id'),
    connections: sorted(topology.connections, 'connection_id'),
    services: sorted(topology.services, 'service_id'),
    firewall_rules: sorted(topology.firewall_rules, 'rule_id'),
  };
  return crypto.createHash('sha256').update(JSON.stringify(canon)).digest('hex');
}

module.exports = { buildGraph, bfsPath, dijkstraPath, candidatePaths, inspectPath, traverse, topologyFingerprint, TRANSIT_TYPES };
