const pool = require('../config/db');
const buildUpdate = require('../utils/sqlUpdate');
const { DEVICE_COLS } = require('../utils/ownership');

const RETURNING =
  'device_id, network_id, device_name, device_type, host(ip_address) AS ip_address, ' +
  'subnet_mask::text AS subnet_mask, security_status, pos_x, pos_y';

async function listByNetwork(networkId) {
  const { rows } = await pool.query(
    `SELECT ${DEVICE_COLS} FROM devices d WHERE d.network_id = $1 ORDER BY d.device_name`,
    [networkId]
  );
  return rows;
}

async function ipTaken(networkId, ip, excludeDeviceId = null) {
  const { rows } = await pool.query(
    `SELECT 1 FROM devices WHERE network_id = $1 AND ip_address = $2::inet
       AND ($3::uuid IS NULL OR device_id <> $3::uuid)`,
    [networkId, ip, excludeDeviceId]
  );
  return rows.length > 0;
}

// First free address 10.0.0.1 - 10.0.0.254 in this network
async function nextFreeIp(networkId) {
  const { rows } = await pool.query('SELECT host(ip_address) AS ip FROM devices WHERE network_id = $1', [networkId]);
  const used = new Set(rows.map((r) => r.ip));
  for (let i = 1; i <= 254; i += 1) {
    if (!used.has(`10.0.0.${i}`)) return `10.0.0.${i}`;
  }
  return null;
}

async function create(networkId, d) {
  const { rows } = await pool.query(
    `INSERT INTO devices (network_id, device_name, device_type, ip_address, subnet_mask, pos_x, pos_y)
     VALUES ($1, $2, $3, $4::inet, $5::cidr, $6, $7) RETURNING ${RETURNING}`,
    [networkId, d.device_name, d.device_type, d.ip_address, d.subnet_mask, d.pos_x ?? 0, d.pos_y ?? 0]
  );
  return rows[0];
}

async function update(deviceId, fields) {
  const q = buildUpdate(
    'devices',
    'device_id',
    deviceId,
    fields,
    ['device_name', 'device_type', 'ip_address', 'subnet_mask', 'security_status', 'pos_x', 'pos_y'],
    RETURNING
  );
  if (!q) return null;
  const { rows } = await pool.query(q.text, q.values);
  return rows[0];
}

async function remove(deviceId) {
  await pool.query('DELETE FROM devices WHERE device_id = $1', [deviceId]);
}

module.exports = { listByNetwork, ipTaken, nextFreeIp, create, update, remove };
