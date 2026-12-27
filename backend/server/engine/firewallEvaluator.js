// Stateless 5-tuple firewall logic. Pure functions: no database, easy to test.
// First-match semantics, default-deny (matches Figure 7 in the design doc).
const { parseIPv4, parseCidr, ipInCidr, cidrContains } = require('../utils/ip');

const bySourcePriority = (a, b) => a.priority - b.priority;

function ruleMatches(rule, pkt) {
  const src = parseCidr(rule.source_cidr);
  const dst = parseCidr(rule.destination_cidr);
  if (!src || !dst) return false;
  if (!ipInCidr(pkt.srcInt, src) || !ipInCidr(pkt.dstInt, dst)) return false;
  if (rule.protocol !== 'ANY' && rule.protocol !== pkt.protocol) return false;
  if (rule.destination_port !== null && rule.destination_port !== undefined) {
    if (pkt.protocol === 'ICMP' || rule.destination_port !== pkt.port) return false;
  }
  return true;
}

/**
 * packet = { source_ip, destination_ip, protocol: 'TCP'|'UDP'|'ICMP', port?: number }
 * Returns the verdict plus a trace of every rule that was checked.
 */
function evaluatePacket(rules, packet) {
  const pkt = {
    srcInt: parseIPv4(packet.source_ip),
    dstInt: parseIPv4(packet.destination_ip),
    protocol: packet.protocol,
    port: packet.port ?? null,
  };
  const trace = [];
  for (const rule of [...rules].sort(bySourcePriority)) {
    const matched = ruleMatches(rule, pkt);
    trace.push({ priority: rule.priority, action: rule.action, matched });
    if (matched) {
      const verdict = rule.action === 'ALLOW' ? 'ALLOWED' : 'BLOCKED';
      return {
        verdict,
        message: `${verdict} by Rule #${rule.priority}`,
        default_applied: false,
        matched_rule: rule,
        trace,
      };
    }
  }
  return {
    verdict: 'BLOCKED',
    message: 'BLOCKED by default-deny policy (no rule matched)',
    default_applied: true,
    matched_rule: null,
    trace,
  };
}

// A rule is "shadowed" when an EARLIER rule already covers everything it matches,
// so it can never fire (e.g. an ALLOW placed after an identical BLOCK).
function findShadowed(rules) {
  const sorted = [...rules].sort(bySourcePriority);
  const warnings = [];
  sorted.forEach((later, j) => {
    const lSrc = parseCidr(later.source_cidr);
    const lDst = parseCidr(later.destination_cidr);
    for (let i = 0; i < j; i += 1) {
      const earlier = sorted[i];
      const eSrc = parseCidr(earlier.source_cidr);
      const eDst = parseCidr(earlier.destination_cidr);
      if (!eSrc || !eDst || !lSrc || !lDst) continue;
      const protoCovers = earlier.protocol === 'ANY' || earlier.protocol === later.protocol;
      const portCovers = earlier.destination_port == null || earlier.destination_port === later.destination_port;
      if (cidrContains(eSrc, lSrc) && cidrContains(eDst, lDst) && protoCovers && portCovers) {
        warnings.push({
          rule_id: later.rule_id,
          priority: later.priority,
          shadowed_by_priority: earlier.priority,
          message: `Rule #${later.priority} (${later.action}) never fires: Rule #${earlier.priority} (${earlier.action}) already matches the same traffic first.`,
        });
        break;
      }
    }
  });
  return warnings;
}

module.exports = { evaluatePacket, findShadowed, ruleMatches };
