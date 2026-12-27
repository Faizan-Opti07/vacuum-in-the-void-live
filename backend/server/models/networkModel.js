const pool = require('../config/db');
const buildUpdate = require('../utils/sqlUpdate');
const { DEVICE_COLS } = require('../utils/ownership');

async function create(userId, { name, description = null, is_template = false }) {
  const { rows } = await pool.query(
    `INSERT INTO networks (user_id, name, description, is_template)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [userId, name, description, is_template]
  );
  return rows[0];
}

async function listByUser(userId) {
  const { rows } = await pool.query(
    `SELECT n.*, (SELECT COUNT(*) FROM devices d WHERE d.network_id = n.network_id)::int AS device_count
     FROM networks n WHERE n.user_id = $1 ORDER BY n.created_at DESC`,
    [userId]
  );
  return rows;
}

async function update(networkId, fields) {
  const q = buildUpdate('networks', 'network_id', networkId, fields, ['name', 'description', 'is_template']);
  if (!q) return null;
  const { rows } = await pool.query(q.text, q.values);
  return rows[0];
}

async function remove(networkId) {
  await pool.query('DELETE FROM networks WHERE network_id = $1', [networkId]);
}

// Everything the simulation engine / canvas needs, in one call
async function loadTopology(networkId) {
  const [devices, connections, services, rules] = await Promise.all([
    pool.query(`SELECT ${DEVICE_COLS} FROM devices d WHERE d.network_id = $1 ORDER BY d.device_name`, [networkId]),
    pool.query('SELECT * FROM connections WHERE network_id = $1', [networkId]),
    pool.query(
      `SELECT s.* FROM ports_services s JOIN devices d ON d.device_id = s.device_id
       WHERE d.network_id = $1 ORDER BY s.port_number`,
      [networkId]
    ),
    pool.query(
      `SELECT r.rule_id, r.device_id, r.priority, r.source_cidr::text AS source_cidr,
              r.destination_cidr::text AS destination_cidr, r.protocol, r.destination_port, r.action
       FROM firewall_rules r JOIN devices d ON d.device_id = r.device_id
       WHERE d.network_id = $1 ORDER BY r.device_id, r.priority`,
      [networkId]
    ),
  ]);
  return {
    devices: devices.rows,
    connections: connections.rows,
    services: services.rows,
    firewall_rules: rules.rows,
  };
}

module.exports = { create, listByUser, update, remove, loadTopology };
