const pool = require('../config/db');
const buildUpdate = require('../utils/sqlUpdate');

async function bothDevicesInNetwork(networkId, idA, idB) {
  const { rows } = await pool.query(
    'SELECT device_id FROM devices WHERE network_id = $1 AND device_id = ANY($2::uuid[])',
    [networkId, [idA, idB]]
  );
  return rows.length === 2;
}

// A link A-B is the same as B-A (duplex), so check both directions
async function linkExists(networkId, idA, idB) {
  const { rows } = await pool.query(
    `SELECT 1 FROM connections WHERE network_id = $1
       AND ((source_device_id = $2 AND target_device_id = $3) OR (source_device_id = $3 AND target_device_id = $2))`,
    [networkId, idA, idB]
  );
  return rows.length > 0;
}

async function create(networkId, c) {
  const { rows } = await pool.query(
    `INSERT INTO connections (network_id, source_device_id, target_device_id, cost_metric, bandwidth_mbps)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [networkId, c.source_device_id, c.target_device_id, c.cost_metric, c.bandwidth_mbps]
  );
  return rows[0];
}

async function listByNetwork(networkId) {
  const { rows } = await pool.query(
    `SELECT c.*, s.device_name AS source_name, t.device_name AS target_name
     FROM connections c
     JOIN devices s ON s.device_id = c.source_device_id
     JOIN devices t ON t.device_id = c.target_device_id
     WHERE c.network_id = $1 ORDER BY s.device_name, t.device_name`,
    [networkId]
  );
  return rows;
}

async function update(connectionId, fields) {
  const q = buildUpdate('connections', 'connection_id', connectionId, fields, [
    'cost_metric',
    'bandwidth_mbps',
    'is_active',
  ]);
  if (!q) return null;
  const { rows } = await pool.query(q.text, q.values);
  return rows[0];
}

async function remove(connectionId) {
  await pool.query('DELETE FROM connections WHERE connection_id = $1', [connectionId]);
}

module.exports = { bothDevicesInNetwork, linkExists, create, listByNetwork, update, remove };
