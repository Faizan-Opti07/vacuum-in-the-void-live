const serviceModel = require('../models/serviceModel');
const { getOwnedDevice, getOwnedService } = require('../utils/ownership');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

exports.create = asyncHandler(async (req, res) => {
  const device = await getOwnedDevice(req.params.deviceId, req.user.id);
  const body = { ...req.body };

  if (await serviceModel.portTaken(device.device_id, body.port_number, body.protocol)) {
    throw httpError(409, `Port ${body.port_number}/${body.protocol} is already used on this device`);
  }
  body.cve_id = body.cve_id ? body.cve_id.toUpperCase() : null;
  body.is_vulnerable = body.cve_id ? true : body.is_vulnerable ?? false; // a CVE means vulnerable

  const service = await serviceModel.create(device.device_id, body);
  res.status(201).json({ success: true, data: service });
});

exports.listByDevice = asyncHandler(async (req, res) => {
  const device = await getOwnedDevice(req.params.deviceId, req.user.id);
  const services = await serviceModel.listByDevice(device.device_id);
  res.json({ success: true, count: services.length, data: services });
});

exports.update = asyncHandler(async (req, res) => {
  const service = await getOwnedService(req.params.serviceId, req.user.id);
  const body = { ...req.body };

  const port = body.port_number ?? service.port_number;
  const proto = body.protocol ?? service.protocol;
  if (
    (body.port_number !== undefined || body.protocol !== undefined) &&
    (await serviceModel.portTaken(service.device_id, port, proto, service.service_id))
  ) {
    throw httpError(409, `Port ${port}/${proto} is already used on this device`);
  }
  if (body.cve_id) {
    body.cve_id = body.cve_id.toUpperCase();
    body.is_vulnerable = true;
  }
  const updated = await serviceModel.update(service.service_id, body);
  res.json({ success: true, data: updated || service });
});

exports.remove = asyncHandler(async (req, res) => {
  const service = await getOwnedService(req.params.serviceId, req.user.id);
  await serviceModel.remove(service.service_id);
  res.json({ success: true, message: 'Service removed' });
});
