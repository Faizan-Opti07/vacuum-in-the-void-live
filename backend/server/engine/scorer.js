// Balanced security + availability score (US-09).
//   100 base
//   - for every vulnerable service: critical 15, high 10, medium 5, low 2 if it is EXPOSED to a source
//     (reachable through the firewalls); only 2 if it is vulnerable but not exposed (patch anyway)
//   - 15 if a public service (HTTP 80, HTTPS 443, DNS 53) is dropped by firewalls for EVERY client PC
const { buildGraph, traverse, candidatePaths } = require('./graphEngine');
const { lookupCve } = require('./cveCatalog');
const { parseIPv4 } = require('../utils/ip');

const POINTS = { critical: 15, high: 10, medium: 5, low: 2 };
const AVAILABILITY_PENALTY = 15;
const PUBLIC_SERVICES = [
  { port: 80, protocols: ['TCP'], label: 'HTTP' },
  { port: 443, protocols: ['TCP'], label: 'HTTPS' },
  { port: 53, protocols: ['TCP', 'UDP'], label: 'DNS' },
];

function isPrivateIp(ip) {
  const n = parseIPv4(ip);
  if (n === null) return true;
  const a = n >>> 24;
  const b = (n >>> 16) & 255;
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

const severityOf = (cvss) => (cvss >= 9 ? 'critical' : cvss >= 7 ? 'high' : cvss >= 4 ? 'medium' : 'low');

// Collects the facts both the score and the recommendations are built from
function analyze(topology) {
  const graph = buildGraph(topology);
  const all = [...graph.devices.values()];
  const pcs = all.filter((d) => d.device_type === 'PC');
  const publicPcs = pcs.filter((d) => !isPrivateIp(d.ip_address));
  const sources = publicPcs.length ? publicPcs : pcs;

  const vulnerabilities = [];
  for (const s of topology.services.filter((x) => x.is_vulnerable)) {
    const device = graph.devices.get(s.device_id);
    if (!device) continue;
    const entry = lookupCve(s.cve_id);
    const cvss = entry ? entry.cvss : 7.5;
    const attempts = sources
      .filter((src) => src.device_id !== device.device_id)
      .map((src) => ({ src, t: traverse(graph, src.device_id, device.device_id, { protocol: s.protocol, port: s.port_number }) }));
    const open = attempts.filter((a) => a.t.reachable);
    const blocked = attempts.find((a) => !a.t.reachable && a.t.blocked_at);
    vulnerabilities.push({
      service: s, device, entry, cve_id: s.cve_id, cvss, severity: severityOf(cvss),
      exposed: open.length > 0,
      exposed_from: open.map((a) => a.src.device_name),
      exposed_path: open.length ? open[0].t.path.map((id) => graph.devices.get(id)) : [],
      protected_by: blocked ? blocked.t.blocked_at : null,
    });
  }

  const availability = [];
  for (const dev of all.filter((d) => d.device_type === 'SERVER')) {
    for (const s of graph.servicesByDevice.get(dev.device_id) || []) {
      const pub = PUBLIC_SERVICES.find((p) => p.port === s.port_number && p.protocols.includes(s.protocol));
      if (!pub) continue;
      const clients = pcs.filter((c) => candidatePaths(graph, c.device_id, dev.device_id).length > 0);
      if (!clients.length) continue; // nobody can reach it by topology, so it is not a firewall problem
      const tries = clients.map((c) => traverse(graph, c.device_id, dev.device_id, { protocol: s.protocol, port: s.port_number }));
      const dropped = tries.every((t) => !t.reachable);
      availability.push({ device: dev, service: s, label: pub.label, dropped,
        blocked_at: dropped ? (tries.find((t) => t.blocked_at) || {}).blocked_at || null : null });
    }
  }
  return { graph, topology, sources, vulnerabilities, availability };
}

function computeScore(analysis) {
  const deductions = [];
  for (const v of analysis.vulnerabilities) {
    const points = v.exposed ? POINTS[v.severity] : Math.min(2, POINTS[v.severity]);
    deductions.push({
      type: v.exposed ? 'EXPOSED_VULNERABILITY' : 'UNEXPOSED_VULNERABILITY',
      device_name: v.device.device_name, port: v.service.port_number, protocol: v.service.protocol,
      cve_id: v.cve_id, severity: v.severity, points,
      reason: v.exposed
        ? `${v.severity.toUpperCase()} ${v.cve_id || 'vulnerability'} on ${v.device.device_name}:${v.service.port_number} is reachable from ${v.exposed_from.join(', ')}`
        : `${v.cve_id || 'Vulnerability'} on ${v.device.device_name}:${v.service.port_number} is not reachable from outside, but should still be patched`,
    });
  }
  for (const a of analysis.availability.filter((x) => x.dropped)) {
    deductions.push({
      type: 'AVAILABILITY_LOSS', device_name: a.device.device_name, port: a.service.port_number,
      protocol: a.service.protocol, severity: 'availability', points: AVAILABILITY_PENALTY,
      reason: `Legitimate ${a.label} traffic to ${a.device.device_name} is dropped by firewall ${a.blocked_at ? a.blocked_at.device_name : ''}: the firewall is too strict`,
    });
  }
  const total = deductions.reduce((sum, d) => sum + d.points, 0);
  const score = Math.max(0, 100 - total);
  const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';
  return {
    score, grade, total_deducted: total, deductions,
    summary: {
      vulnerable_services: analysis.vulnerabilities.length,
      exposed_services: analysis.vulnerabilities.filter((v) => v.exposed).length,
      availability_issues: analysis.availability.filter((a) => a.dropped).length,
    },
    notes: 'Availability is checked against all PC devices. Add a legitimate customer PC so blocking an attacker is not counted as a loss of service.',
  };
}

module.exports = { analyze, computeScore, isPrivateIp };
