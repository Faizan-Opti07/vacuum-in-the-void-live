// What-If: apply PROPOSED changes to an in-memory COPY of the topology (nothing is saved in the database)
const { parseCidr } = require('../utils/ip');
const httpError = require('../utils/httpError');

const RANK = { COMPROMISED: 3, EXPLOIT_FAILED: 2, REACHABLE_BUT_SECURE: 1, BLOCKED: 0 };

function applyChanges(topology, changes = {}) {
  const t = JSON.parse(JSON.stringify(topology));
  const applied = [];
  const devName = (id) => (t.devices.find((d) => d.device_id === id) || {}).device_name;

  (changes.remove_rule_ids || []).forEach((id) => {
    const rule = t.firewall_rules.find((r) => r.rule_id === id);
    if (!rule) throw httpError(400, `Rule ${id} not found in this network`);
    t.firewall_rules = t.firewall_rules.filter((r) => r.rule_id !== id);
    applied.push(`Removed rule #${rule.priority} (${rule.action}) from ${devName(rule.device_id)}`);
  });

  (changes.add_rules || []).forEach((r, i) => {
    const dev = t.devices.find((d) => d.device_id === r.device_id);
    if (!dev) throw httpError(400, `Device ${r.device_id} not found in this network`);
    if (dev.device_type !== 'FIREWALL') throw httpError(400, `${dev.device_name} is not a FIREWALL`);
    if (r.destination_port != null && (r.protocol === 'ANY' || r.protocol === 'ICMP')) {
      throw httpError(400, 'A destination port can only be used with protocol TCP or UDP');
    }
    const existing = t.firewall_rules.filter((x) => x.device_id === dev.device_id).map((x) => x.priority);
    t.firewall_rules.push({
      rule_id: `whatif-${i + 1}`, device_id: dev.device_id,
      priority: (existing.length ? Math.min(...existing) : 1) - 1 - i, // new rules go to the TOP
      source_cidr: parseCidr(r.source_cidr).cidr, destination_cidr: parseCidr(r.destination_cidr).cidr,
      protocol: r.protocol, destination_port: r.destination_port ?? null, action: r.action,
    });
    applied.push(`Added ${r.action} rule on ${dev.device_name}: ${r.protocol}${r.destination_port ? '/' + r.destination_port : ''} ${r.source_cidr} -> ${r.destination_cidr}`);
  });

  // Renumber touched firewalls 1..n so messages say "Rule #1" instead of "Rule #0"
  [...new Set((changes.add_rules || []).map((r) => r.device_id))].forEach((deviceId) => {
    t.firewall_rules.filter((x) => x.device_id === deviceId).sort((a, b) => a.priority - b.priority)
      .forEach((x, i) => { x.priority = i + 1; });
  });

  (changes.set_services || []).forEach((c) => {
    const s = t.services.find((x) => x.service_id === c.service_id);
    if (!s) throw httpError(400, `Service ${c.service_id} not found in this network`);
    if (c.service_version !== undefined) s.service_version = c.service_version;
    if (c.is_vulnerable !== undefined) s.is_vulnerable = c.is_vulnerable;
    if (c.cve_id !== undefined) s.cve_id = c.cve_id;
    applied.push(`Changed service ${s.service_name}:${s.port_number} on ${devName(s.device_id)}`);
  });

  (changes.set_links || []).forEach((c) => {
    const l = t.connections.find((x) => x.connection_id === c.connection_id);
    if (!l) throw httpError(400, `Connection ${c.connection_id} not found in this network`);
    l.is_active = c.is_active;
    applied.push(`${c.is_active ? 'Enabled' : 'Disabled'} link ${devName(l.source_device_id)} <-> ${devName(l.target_device_id)}`);
  });
  return { topology: t, applied };
}

function compare(before, after) {
  const rb = RANK[before.final_result];
  const ra = RANK[after.final_result];
  const sb = before.security_score;
  const sa = after.security_score;
  const delta = sb === null || sb === undefined ? null : sa - sb;
  const where = after.blocked_at ? ` at ${after.blocked_at.device_name}${after.blocked_at.rule_priority ? ` (Rule #${after.blocked_at.rule_priority})` : ' (default deny)'}` : '';
  return {
    outcome_before: before.final_result, outcome_after: after.final_result,
    outcome_changed: rb !== ra, improved: ra < rb, worsened: ra > rb,
    score_before: sb ?? null, score_after: sa, score_delta: delta,
    summary: `Before: ${before.final_result}. After: ${after.final_result}${where}.` +
      (delta === null ? ` Security score now ${sa}.` : ` Security score ${sb} -> ${sa} (${delta >= 0 ? '+' : ''}${delta}).`),
  };
}

module.exports = { applyChanges, compare, RANK };
