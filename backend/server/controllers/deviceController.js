const deviceModel = require('../models/deviceModel');
const { getOwnedNetwork, getOwnedDevice } = require('../utils/ownership');
const { normalizeSubnet, prefixOf } = require('../utils/ip');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

exports.create = asyncHandler(async (req, res) => {
  const { networkId } = req.params;
  await getOwnedNetwork(networkId, req.user.id);
  const body = req.body;

  const ip = body.ip_address || (await deviceModel.nextFreeIp(networkId));
  if (!ip) throw httpError(400, 'No free IP left in 10.0.0.0/24');
  if (await deviceModel.ipTaken(networkId, ip)) throw httpError(409, `IP ${ip} is already used in this network`);

  const subnet = normalizeSubnet(ip, body.subnet_mask ?? 24);
  const device = await deviceModel.create(networkId, { ...body, ip_address: ip, subnet_mask: subnet });
  res.status(201).json({ success: true, data: device });
});

exports.listByNetwork = asyncHandler(async (req, res) => {
  await getOwnedNetwork(req.params.networkId, req.user.id);
  const devices = await deviceModel.listByNetwork(req.params.networkId);
  res.json({ success: true, count: devices.length, data: devices });
});

exports.get = asyncHandler(async (req, res) => {
  const device = await getOwnedDevice(req.params.deviceId, req.user.id);
  res.json({ success: true, data: device });
});

exports.update = asyncHandler(async (req, res) => {
  const device = await getOwnedDevice(req.params.deviceId, req.user.id);
  const body = { ...req.body };

  if (body.ip_address !== undefined || body.subnet_mask !== undefined) {
    const ip = body.ip_address ?? device.ip_address;
    if (body.ip_address && (await deviceModel.ipTaken(device.network_id, ip, device.device_id))) {
      throw httpError(409, `IP ${ip} is already used in this network`);
    }
    body.subnet_mask = normalizeSubnet(ip, body.subnet_mask ?? prefixOf(device.subnet_mask));
  }

  const updated = await deviceModel.update(device.device_id, body);
  res.json({ success: true, data: updated || device });
});

exports.remove = asyncHandler(async (req, res) => {
  const device = await getOwnedDevice(req.params.deviceId, req.user.id);
  await deviceModel.remove(device.device_id);
  res.json({ success: true, message: 'Device deleted (with its links, services and rules)' });
});
