const pool = require('../config/db');
const buildUpdate = require('../utils/sqlUpdate');

async function portTaken(deviceId, port, protocol, excludeServiceId = null) {
  const { rows } = await pool.query(
    `SELECT 1 FROM ports_services WHERE device_id = $1 AND port_number = $2 AND protocol = $3
       AND ($4::uuid IS NULL OR service_id <> $4::uuid)`,
    [deviceId, port, protocol, excludeServiceId]
  );
  return rows.length > 0;
}

async function create(deviceId, s) {
  const { rows } = await pool.query(
    `INSERT INTO ports_services (device_id, port_number, protocol, service_name, service_version, is_vulnerable, cve_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [deviceId, s.port_number, s.protocol, s.service_name, s.service_version, s.is_vulnerable, s.cve_id]
  );
  return rows[0];
}

async function listByDevice(deviceId) {
  const { rows } = await pool.query(
    'SELECT * FROM ports_services WHERE device_id = $1 ORDER BY port_number, protocol',
    [deviceId]
  );
  return rows;
}

async function update(serviceId, fields) {
  const q = buildUpdate('ports_services', 'service_id', serviceId, fields, [
    'port_number',
    'protocol',
    'service_name',
    'service_version',
    'cve_id',
    'is_vulnerable',
  ]);
  if (!q) return null;
  const { rows } = await pool.query(q.text, q.values);
  return rows[0];
}

async function remove(serviceId) {
  await pool.query('DELETE FROM ports_services WHERE service_id = $1', [serviceId]);
}

module.exports = { portTaken, create, listByDevice, update, remove };
