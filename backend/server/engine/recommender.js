// Rule-based prescriptive recommendations (US-13)
const { findShadowed } = require('./firewallEvaluator');

const ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

function generateRecommendations(analysis) {
  const { graph, topology, vulnerabilities, availability } = analysis;
  const recs = [];
  const add = (severity, category, title, detail, device) =>
    recs.push({ severity, category, title, detail, device_id: device ? device.device_id : null, device_name: device ? device.device_name : null });

  const firewalls = [...graph.devices.values()].filter((d) => d.device_type === 'FIREWALL');

  for (const v of vulnerabilities) {
    const s = v.service;
    const where = `${v.device.device_name}:${s.protocol}/${s.port_number}`;
    if (v.exposed) {
      const fwOnPath = v.exposed_path.filter((d) => d.device_type === 'FIREWALL');
      if (fwOnPath.length) {
        add(v.severity, 'FIREWALL', `Restrict ${s.service_name} ${s.protocol}/${s.port_number} on ${v.device.device_name}`,
          `${where} (${v.cve_id || 'vulnerable'}) is reachable from ${v.exposed_from.join(', ')}. Add a BLOCK rule for ${s.protocol} ${s.port_number} to ${v.device.ip_address} from untrusted sources on firewall ${fwOnPath[0].device_name}, above any broader ALLOW rule.`,
          fwOnPath[0]);
      } else if (firewalls.length) {
        add(v.severity, 'SEGMENTATION', `Route traffic to ${v.device.device_name} through a firewall`,
          `${where} is reachable from ${v.exposed_from.join(', ')} with no firewall on the path. Link ${v.device.device_name} behind firewall ${firewalls[0].device_name} and block ${s.protocol}/${s.port_number} from untrusted sources.`, v.device);
      } else {
        add('critical', 'SEGMENTATION', `Place a firewall in front of ${v.device.device_name}`,
          `${where} is reachable from ${v.exposed_from.join(', ')} and the network has no firewall. Add a FIREWALL between the sources and ${v.device.device_name}, with a default-deny policy.`, v.device);
      }
    }
    if (v.entry) {
      add(v.exposed ? 'high' : 'medium', 'PATCH', `Patch ${s.service_name} ${s.service_version} on ${v.device.device_name}`,
        `${v.entry.id} (${v.entry.name}, CVSS ${v.entry.cvss}) is fixed in ${v.entry.fixed}. Upgrade, then update the service version in the lab.`, v.device);
    } else if (!v.exposed) {
      add('low', 'PATCH', `Review ${s.service_name} on ${v.device.device_name}`, `${where} is flagged vulnerable (${v.cve_id || 'no CVE id'}). Patch it even though it is not exposed (defense in depth).`, v.device);
    }
    if (v.entry && v.entry.requires.outbound_port && v.exposed) {
      add('medium', 'FIREWALL', `Add a default-deny egress rule for ${v.device.device_name}`,
        `${v.entry.id} needs ${v.device.device_name} to connect out on TCP/${v.entry.requires.outbound_port}. Block outbound traffic from ${v.device.ip_address} except what the server really needs.`, v.device);
    }
  }

  for (const a of availability.filter((x) => x.dropped)) {
    add('high', 'AVAILABILITY', `Allow legitimate ${a.label} traffic to ${a.device.device_name}`,
      `Firewall ${a.blocked_at ? a.blocked_at.device_name : ''} drops all ${a.label} traffic${a.blocked_at && a.blocked_at.rule_priority ? ` (Rule #${a.blocked_at.rule_priority})` : ' (default deny)'}. Add an ALLOW rule for ${a.service.protocol} ${a.service.port_number} to ${a.device.ip_address} for trusted clients, above the blocking rule.`, a.device);
  }

  for (const fw of firewalls) {
    for (const w of findShadowed(graph.rulesByDevice.get(fw.device_id) || [])) {
      add('medium', 'RULE_HYGIENE', `Fix shadowed rule #${w.priority} on ${fw.device_name}`, w.message, fw);
    }
  }

  // Databases linked straight to an end host (no firewall/router between them)
  for (const db of [...graph.devices.values()].filter((d) => d.device_type === 'DATABASE')) {
    const direct = (graph.adj.get(db.device_id) || []).map((e) => graph.devices.get(e.to))
      .filter((d) => d.device_type === 'SERVER' || d.device_type === 'PC');
    if (direct.length) {
      add('high', 'SEGMENTATION', `Segment ${db.device_name} behind a firewall`,
        `${db.device_name} is linked directly to ${direct.map((d) => d.device_name).join(', ')}. If one of them is compromised, the attacker can pivot straight to the database. Put a firewall (or separate subnet) between them.`, db);
    }
  }

  if (!firewalls.length && topology.devices.length > 1 && !recs.some((r) => r.category === 'SEGMENTATION')) {
    add('medium', 'SEGMENTATION', 'Add a firewall to the network', 'There is no firewall, so nothing filters traffic between devices.', null);
  }

  recs.sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  return recs.map((r, i) => ({ id: i + 1, ...r }));
}

module.exports = { generateRecommendations };
