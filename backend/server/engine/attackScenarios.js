// Attack scenarios using the Strategy pattern (IAttackScenario).
// Each scenario runs the 3-stage model:
//   Stage 1 reachability (graphEngine + firewalls)  -> BLOCKED
//   Stage 2 applicability (service / version / CVE) -> REACHABLE_BUT_SECURE
//   Stage 3 preconditions (credentials, egress ...) -> EXPLOIT_FAILED
//   all three pass                                  -> COMPROMISED
const { traverse } = require('./graphEngine');
const { lookupCve, isAffected } = require('./cveCatalog');
const httpError = require('../utils/httpError');

const AUTH_SERVICES = new Set(['SSH', 'RDP', 'FTP', 'TELNET', 'MYSQL', 'POSTGRESQL', 'POSTGRES', 'MSSQL', 'SMB', 'VNC']);

class StepLog {
  constructor() { this.steps = []; }
  add(device, action_taken, details) {
    this.steps.push({ step_number: this.steps.length + 1, device_id: device.device_id,
      device_name: device.device_name, action_taken, details });
  }
  addAll(list, graph) {
    list.forEach((s) => this.add(graph.devices.get(s.device_id), s.action_taken, s.details));
  }
}

const svcLabel = (s) => `${s.service_name} ${s.version_text || s.service_version} on ${s.protocol}/${s.port_number}`;
const skipped = (why) => ({ passed: null, skipped: true, reason: why });
const pathNames = (graph, t) => t.path.map((id) => ({ device_id: id, device_name: graph.devices.get(id).device_name }));

function blockedReason(t) {
  return t.reason === 'NO_ROUTE' ? t.steps[0].details : `Blocked at firewall ${t.blocked_at.device_name}: ${t.blocked_at.message}`;
}

function buildResult(attack_type, final_result, target, log, stages, extra = {}) {
  return {
    attack_type,
    final_result,
    reachability_passed: stages.reachability.passed === true,
    vulnerability_matched: stages.applicability.passed === true,
    exploit_succeeded: stages.preconditions.passed === true,
    compromised_device_id: final_result === 'COMPROMISED' ? target.device_id : null,
    stages,
    steps: log.steps,
    ...extra,
  };
}

// Interface (documentation contract)
class IAttackScenario {
  // eslint-disable-next-line no-unused-vars
  executeScenario(graph, source, target, params) { throw new Error('not implemented'); }
}

// ---------- PORT SCAN ----------
class PortScanScenario extends IAttackScenario {
  executeScenario(graph, source, target) {
    const log = new StepLog();
    const services = graph.servicesByDevice.get(target.device_id) || [];
    log.add(source, 'FORWARDED', `Port scan started from ${source.device_name} against ${target.device_name} (${target.ip_address})`);

    if (!services.length) {
      const t = traverse(graph, source.device_id, target.device_id, { protocol: 'ICMP' });
      if (!t.reachable) {
        log.add(source, 'BLOCKED', blockedReason(t));
        return buildResult('PORT_SCAN', 'BLOCKED', target, log,
          { reachability: { passed: false, reason: blockedReason(t) }, applicability: skipped('Stage 1 failed'), preconditions: skipped('Stage 1 failed') },
          { path: pathNames(graph, t), blocked_at: t.blocked_at, ports: [] });
      }
      log.add(target, 'INSPECTED', `${target.device_name} is reachable but has no listening services`);
      return buildResult('PORT_SCAN', 'REACHABLE_BUT_SECURE', target, log,
        { reachability: { passed: true, reason: 'Host reachable, no open ports' }, applicability: skipped('No services'), preconditions: skipped('Port scans do not exploit') },
        { path: pathNames(graph, t), blocked_at: null, ports: [] });
    }

    const ports = [];
    let firstBlock = null;
    let openPath = null;
    for (const s of services) {
      const t = traverse(graph, source.device_id, target.device_id, { protocol: s.protocol, port: s.port_number });
      if (t.reachable) {
        if (!openPath) openPath = t;
        ports.push({ port: s.port_number, protocol: s.protocol, service: s.service_name, version: s.service_version,
          state: 'open', vulnerable: s.is_vulnerable, cve_id: s.cve_id, via_alternate: t.via_alternate });
        log.add(target, 'INSPECTED', `${s.protocol}/${s.port_number} (${s.service_name}) is OPEN: SYN-ACK received`);
      } else {
        if (!firstBlock) firstBlock = t;
        ports.push({ port: s.port_number, protocol: s.protocol, service: s.service_name, version: s.service_version,
          state: 'filtered', reason: blockedReason(t) });
        const where = t.blocked_at ? graph.devices.get(t.blocked_at.device_id) : source;
        log.add(where, 'BLOCKED', `${s.protocol}/${s.port_number} (${s.service_name}) is FILTERED: ${blockedReason(t)}`);
      }
    }
    const open = ports.filter((p) => p.state === 'open');
    const vulnOpen = open.filter((p) => p.vulnerable);
    const final = open.length ? 'REACHABLE_BUT_SECURE' : 'BLOCKED';
    return buildResult('PORT_SCAN', final, target, log, {
      reachability: { passed: open.length > 0, reason: open.length ? `${open.length} open port(s) found` : 'All ports filtered' },
      applicability: open.length ? { passed: vulnOpen.length > 0, reason: `${vulnOpen.length} open port(s) flagged vulnerable` } : skipped('Stage 1 failed'),
      preconditions: skipped('Port scans discover services, they do not exploit them'),
    }, { path: pathNames(graph, openPath || firstBlock), blocked_at: open.length ? null : firstBlock.blocked_at, ports });
  }
}

// ---------- shared logic for EXPLOIT and LATERAL_MOVE ----------
class ExploitScenario extends IAttackScenario {
  constructor(type, needsCompromisedSource) {
    super();
    this.type = type;
    this.needsCompromisedSource = needsCompromisedSource;
  }

  executeScenario(graph, source, target, params = {}) {
    if (this.needsCompromisedSource && !['COMPROMISED', 'PIVOT'].includes(source.security_status)) {
      throw httpError(400, `Lateral movement needs a COMPROMISED source. ${source.device_name} is ${source.security_status}. ` +
        'Compromise it first (EXPLOIT), or set its security_status to COMPROMISED.');
    }
    const log = new StepLog();
    const services = graph.servicesByDevice.get(target.device_id) || [];
    const proto = params.protocol || 'TCP';
    const svc = params.port !== undefined
      ? services.find((s) => s.port_number === params.port && s.protocol === proto)
      : services.find((s) => s.is_vulnerable && s.cve_id) || services.find((s) => s.is_vulnerable);

    // ---- Stage 1: reachability
    const packet = svc ? { protocol: svc.protocol, port: svc.port_number } : { protocol: 'ICMP' };
    const t = traverse(graph, source.device_id, target.device_id, packet);
    log.addAll(t.steps, graph);
    if (!t.reachable) {
      return buildResult(this.type, 'BLOCKED', target, log,
        { reachability: { passed: false, reason: blockedReason(t) }, applicability: skipped('Stage 1 failed'), preconditions: skipped('Stage 1 failed') },
        { path: pathNames(graph, t), blocked_at: t.blocked_at, via_alternate: false });
    }
    const stage1 = { passed: true, reason: t.via_alternate ? 'Reachable through an alternate route that bypasses the blocking firewall' : 'Packet reached the target through all firewalls', via_alternate: t.via_alternate };
    const common = { path: pathNames(graph, t), blocked_at: null, via_alternate: t.via_alternate };

    // ---- Stage 2: applicability
    let entry = null;
    let fail2 = null;
    if (!svc) fail2 = params.port !== undefined ? `No service listening on ${proto}/${params.port}` : 'No vulnerable service on the target';
    else if (!svc.is_vulnerable) fail2 = `${svcLabel(svc)} is not flagged vulnerable (patched or not exposed to a CVE)`;
    else {
      entry = lookupCve(svc.cve_id);
      if (entry && !isAffected(entry, svc.service_version)) {
        fail2 = `${svc.service_name} ${svc.service_version} is not affected by ${entry.id} (${entry.name}); fixed in ${entry.fixed}`;
      }
    }
    if (fail2) {
      log.add(target, 'INSPECTED', `Exploit not applicable: ${fail2}`);
      return buildResult(this.type, 'REACHABLE_BUT_SECURE', target, log,
        { reachability: stage1, applicability: { passed: false, reason: fail2 }, preconditions: skipped('Stage 2 failed') }, common);
    }
    const stage2 = { passed: true, cve_id: svc.cve_id, cvss: entry ? entry.cvss : null,
      reason: entry ? `${svc.service_name} ${svc.service_version} is affected by ${entry.id} (${entry.name})` : `${svc.cve_id || 'Vulnerable service'} not in catalog: treated as exploitable` };

    // ---- Stage 3: preconditions
    const checks = [{ name: 'payload_delivery', passed: true, detail: 'Payload can be delivered (Stage 1 passed)' }];
    const req = entry ? entry.requires : { authentication: 'none' };
    if (req.authentication === 'valid_credentials') {
      const ok = params.has_credentials === true;
      checks.push({ name: 'authentication', passed: ok, detail: ok ? 'Attacker holds valid credentials' : 'Exploit needs valid credentials (local access); none supplied' });
    }
    if (req.outbound_port) {
      const back = traverse(graph, target.device_id, source.device_id, { protocol: 'TCP', port: req.outbound_port });
      checks.push({ name: 'egress', passed: back.reachable,
        detail: back.reachable ? `${target.device_name} can connect back to ${source.device_name} on TCP/${req.outbound_port}`
          : `Exploit needs ${target.device_name} to call back on TCP/${req.outbound_port}, but egress is blocked: ${blockedReason(back)}` });
    }
    const failed = checks.filter((c) => !c.passed);
    if (failed.length) {
      log.add(target, 'INSPECTED', `Exploit failed: ${failed[0].detail}`);
      return buildResult(this.type, 'EXPLOIT_FAILED', target, log,
        { reachability: stage1, applicability: stage2, preconditions: { passed: false, checks, reason: failed[0].detail } }, common);
    }
    log.add(target, 'EXPLOITED', `${svc.cve_id || 'Exploit'} succeeded on ${svc.service_name} ${svc.protocol}/${svc.port_number}: ${target.device_name} is now COMPROMISED`);
    return buildResult(this.type, 'COMPROMISED', target, log,
      { reachability: stage1, applicability: stage2, preconditions: { passed: true, checks, reason: 'All exploit preconditions satisfied' } }, common);
  }
}

// ---------- BRUTE FORCE ----------
class BruteForceScenario extends IAttackScenario {
  executeScenario(graph, source, target, params = {}) {
    const log = new StepLog();
    const services = graph.servicesByDevice.get(target.device_id) || [];
    const proto = params.protocol || 'TCP';
    const svc = params.port !== undefined
      ? services.find((s) => s.port_number === params.port && s.protocol === proto)
      : services.find((s) => AUTH_SERVICES.has(String(s.service_name).toUpperCase()));

    const packet = svc ? { protocol: svc.protocol, port: svc.port_number } : { protocol: 'ICMP' };
    const t = traverse(graph, source.device_id, target.device_id, packet);
    log.addAll(t.steps, graph);
    if (!t.reachable) {
      return buildResult('BRUTE_FORCE', 'BLOCKED', target, log,
        { reachability: { passed: false, reason: blockedReason(t) }, applicability: skipped('Stage 1 failed'), preconditions: skipped('Stage 1 failed') },
        { path: pathNames(graph, t), blocked_at: t.blocked_at });
    }
    const stage1 = { passed: true, reason: 'Login service reachable: exposure flagged' };
    const common = { path: pathNames(graph, t), blocked_at: null, via_alternate: t.via_alternate };

    let fail2 = null;
    if (!svc) fail2 = 'No password-protected service (SSH, RDP, FTP, ...) found on the target';
    else if (!AUTH_SERVICES.has(String(svc.service_name).toUpperCase())) fail2 = `${svc.service_name} on ${svc.protocol}/${svc.port_number} does not use password authentication`;
    if (fail2) {
      log.add(target, 'INSPECTED', fail2);
      return buildResult('BRUTE_FORCE', 'REACHABLE_BUT_SECURE', target, log,
        { reachability: stage1, applicability: { passed: false, reason: fail2 }, preconditions: skipped('Stage 2 failed') }, common);
    }
    const stage2 = { passed: true, reason: `${svc.service_name} on ${svc.protocol}/${svc.port_number} accepts password logins` };

    const strength = params.password_strength || 'weak';
    if (strength === 'strong') {
      log.add(target, 'INSPECTED', `Brute force failed: ${svc.service_name} account uses a strong password`);
      return buildResult('BRUTE_FORCE', 'EXPLOIT_FAILED', target, log,
        { reachability: stage1, applicability: stage2, preconditions: { passed: false, reason: 'Strong password: dictionary attack exhausted' } }, common);
    }
    log.add(target, 'EXPLOITED', `Brute force guessed a weak ${svc.service_name} password: ${target.device_name} is now COMPROMISED`);
    return buildResult('BRUTE_FORCE', 'COMPROMISED', target, log,
      { reachability: stage1, applicability: stage2, preconditions: { passed: true, reason: 'Weak password guessed' } }, common);
  }
}

const REGISTRY = {
  PORT_SCAN: new PortScanScenario(),
  BRUTE_FORCE: new BruteForceScenario(),
  EXPLOIT: new ExploitScenario('EXPLOIT', false),
  LATERAL_MOVE: new ExploitScenario('LATERAL_MOVE', true),
};

function runScenario(attackType, graph, sourceId, targetId, params = {}) {
  const scenario = REGISTRY[attackType];
  if (!scenario) throw httpError(400, `Unknown attack type ${attackType}`);
  const source = graph.devices.get(sourceId);
  const target = graph.devices.get(targetId);
  if (!source || !target) throw httpError(404, 'Device not found in this network');
  if (sourceId === targetId) throw httpError(400, 'Attacker and target must be different devices');
  const result = scenario.executeScenario(graph, source, target, params);
  return {
    ...result,
    attacker: { device_id: source.device_id, device_name: source.device_name, ip_address: source.ip_address },
    target: { device_id: target.device_id, device_name: target.device_name, ip_address: target.ip_address },
  };
}

module.exports = { runScenario, IAttackScenario, REGISTRY, AUTH_SERVICES };
