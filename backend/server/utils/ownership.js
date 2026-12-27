// "Does this resource belong to the logged-in user?"  Not found OR not yours -> 404 (no info leak).
const pool = require('../config/db');
const httpError = require('./httpError');

// Device columns in the format the API returns (alias d = devices)
const DEVICE_COLS =
  'd.device_id, d.network_id, d.device_name, d.device_type, host(d.ip_address) AS ip_address, ' +
  'd.subnet_mask::text AS subnet_mask, d.security_status, d.pos_x, d.pos_y';

async function one(sql, params, label) {
  const { rows } = await pool.query(sql, params);
  if (!rows[0]) throw httpError(404, `${label} not found`);
  return rows[0];
}

const getOwnedNetwork = (networkId, userId) =>
  one('SELECT * FROM networks WHERE network_id = $1 AND user_id = $2', [networkId, userId], 'Network');

const getOwnedDevice = (deviceId, userId) =>
  one(
    `SELECT ${DEVICE_COLS} FROM devices d JOIN networks n ON n.network_id = d.network_id
     WHERE d.device_id = $1 AND n.user_id = $2`,
    [deviceId, userId],
    'Device'
  );

const getOwnedConnection = (connectionId, userId) =>
  one(
    `SELECT c.* FROM connections c JOIN networks n ON n.network_id = c.network_id
     WHERE c.connection_id = $1 AND n.user_id = $2`,
    [connectionId, userId],
    'Connection'
  );

const getOwnedService = (serviceId, userId) =>
  one(
    `SELECT s.* FROM ports_services s
     JOIN devices d ON d.device_id = s.device_id
     JOIN networks n ON n.network_id = d.network_id
     WHERE s.service_id = $1 AND n.user_id = $2`,
    [serviceId, userId],
    'Service'
  );

const getOwnedRule = (ruleId, userId) =>
  one(
    `SELECT r.rule_id, r.device_id, r.priority, r.source_cidr::text AS source_cidr,
            r.destination_cidr::text AS destination_cidr, r.protocol, r.destination_port, r.action
     FROM firewall_rules r
     JOIN devices d ON d.device_id = r.device_id
     JOIN networks n ON n.network_id = d.network_id
     WHERE r.rule_id = $1 AND n.user_id = $2`,
    [ruleId, userId],
    'Firewall rule'
  );

module.exports = {
  DEVICE_COLS,
  getOwnedNetwork,
  getOwnedDevice,
  getOwnedConnection,
  getOwnedService,
  getOwnedRule,
};
