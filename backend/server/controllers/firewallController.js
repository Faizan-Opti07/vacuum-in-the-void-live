const firewallModel = require('../models/firewallModel');
const { getOwnedDevice, getOwnedRule } = require('../utils/ownership');
const { parseCidr } = require('../utils/ip');
const { evaluatePacket, findShadowed } = require('../engine/firewallEvaluator');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

// Rules can only live on FIREWALL devices
async function getOwnedFirewall(deviceId, userId) {
  const device = await getOwnedDevice(deviceId, userId);
  if (device.device_type !== 'FIREWALL') throw httpError(400, 'This device is not a FIREWALL');
  return device;
}

function checkPortWithProtocol(protocol, port) {
  if (port !== null && port !== undefined && (protocol === 'ANY' || protocol === 'ICMP')) {
    throw httpError(400, 'A destination port can only be used with protocol TCP or UDP');
  }
}

const canonical = (fields) => {
  const out = { ...fields };
  if (out.source_cidr) out.source_cidr = parseCidr(out.source_cidr).cidr;
  if (out.destination_cidr) out.destination_cidr = parseCidr(out.destination_cidr).cidr;
  return out;
};

exports.create = asyncHandler(async (req, res) => {
  const device = await getOwnedFirewall(req.params.deviceId, req.user.id);
  const body = canonical(req.body);
  checkPortWithProtocol(body.protocol, body.destination_port);

  const priority = body.priority ?? (await firewallModel.nextPriority(device.device_id));
  if (await firewallModel.priorityTaken(device.device_id, priority)) {
    throw httpError(409, `Priority ${priority} is already used. Pick another or use the reorder endpoint.`);
  }
  const rule = await firewallModel.create(device.device_id, { ...body, priority });
  const rules = await firewallModel.listByDevice(device.device_id);
  res.status(201).json({ success: true, data: rule, warnings: findShadowed(rules) });
});

exports.list = asyncHandler(async (req, res) => {
  const device = await getOwnedFirewall(req.params.deviceId, req.user.id);
  const rules = await firewallModel.listByDevice(device.device_id);
  res.json({ success: true, count: rules.length, data: rules, warnings: findShadowed(rules) });
});

exports.update = asyncHandler(async (req, res) => {
  const rule = await getOwnedRule(req.params.ruleId, req.user.id);
  const body = canonical(req.body);

  const merged = { ...rule, ...body };
  checkPortWithProtocol(merged.protocol, merged.destination_port);
  if (body.priority !== undefined && (await firewallModel.priorityTaken(rule.device_id, body.priority, rule.rule_id))) {
    throw httpError(409, `Priority ${body.priority} is already used. Use the reorder endpoint to swap rules.`);
  }
  const updated = await firewallModel.update(rule.rule_id, body);
  const rules = await firewallModel.listByDevice(rule.device_id);
  res.json({ success: true, data: updated || rule, warnings: findShadowed(rules) });
});

exports.remove = asyncHandler(async (req, res) => {
  const rule = await getOwnedRule(req.params.ruleId, req.user.id);
  await firewallModel.remove(rule.rule_id);
  const rules = await firewallModel.listByDevice(rule.device_id);
  res.json({ success: true, message: 'Rule deleted', warnings: findShadowed(rules) });
});

// Body: { "order": ["ruleId-first", "ruleId-second", ...] }  -> priorities become 1..n
exports.reorder = asyncHandler(async (req, res) => {
  const device = await getOwnedFirewall(req.params.deviceId, req.user.id);
  const existing = await firewallModel.listByDevice(device.device_id);
  const { order } = req.body;

  const sameSet =
    order.length === existing.length &&
    new Set(order).size === order.length &&
    existing.every((r) => order.includes(r.rule_id));
  if (!sameSet) throw httpError(400, 'order must list every rule of this firewall exactly once');

  await firewallModel.reorder(device.device_id, order);
  const rules = await firewallModel.listByDevice(device.device_id);
  res.json({ success: true, data: rules, warnings: findShadowed(rules) });
});

// Standalone packet tester (US-10): "would this packet pass this firewall?"
exports.test = asyncHandler(async (req, res) => {
  const device = await getOwnedFirewall(req.params.deviceId, req.user.id);
  const { source_ip, destination_ip, protocol, port } = req.body;
  if ((protocol === 'TCP' || protocol === 'UDP') && port === undefined) {
    throw httpError(400, 'port is required for TCP/UDP');
  }
  const rules = await firewallModel.listByDevice(device.device_id);
  const result = evaluatePacket(rules, { source_ip, destination_ip, protocol, port });
  res.json({ success: true, data: { firewall: device.device_name, packet: req.body, ...result } });
});
