const pool = require('../config/db');
const buildUpdate = require('../utils/sqlUpdate');

const COLS =
  'rule_id, device_id, priority, source_cidr::text AS source_cidr, destination_cidr::text AS destination_cidr, ' +
  'protocol, destination_port, action';

async function listByDevice(deviceId) {
  const { rows } = await pool.query(
    `SELECT ${COLS} FROM firewall_rules WHERE device_id = $1 ORDER BY priority`,
    [deviceId]
  );
  return rows;
}

async function nextPriority(deviceId) {
  const { rows } = await pool.query(
    'SELECT COALESCE(MAX(priority), 0) + 1 AS next FROM firewall_rules WHERE device_id = $1',
    [deviceId]
  );
  return rows[0].next;
}

async function priorityTaken(deviceId, priority, excludeRuleId = null) {
  const { rows } = await pool.query(
    `SELECT 1 FROM firewall_rules WHERE device_id = $1 AND priority = $2
       AND ($3::uuid IS NULL OR rule_id <> $3::uuid)`,
    [deviceId, priority, excludeRuleId]
  );
  return rows.length > 0;
}

async function create(deviceId, r) {
  const { rows } = await pool.query(
    `INSERT INTO firewall_rules (device_id, priority, source_cidr, destination_cidr, protocol, destination_port, action)
     VALUES ($1, $2, $3::cidr, $4::cidr, $5, $6, $7) RETURNING ${COLS}`,
    [deviceId, r.priority, r.source_cidr, r.destination_cidr, r.protocol, r.destination_port ?? null, r.action]
  );
  return rows[0];
}

async function update(ruleId, fields) {
  const q = buildUpdate(
    'firewall_rules',
    'rule_id',
    ruleId,
    fields,
    ['priority', 'source_cidr', 'destination_cidr', 'protocol', 'destination_port', 'action'],
    COLS
  );
  if (!q) return null;
  const { rows } = await pool.query(q.text, q.values);
  return rows[0];
}

async function remove(ruleId) {
  await pool.query('DELETE FROM firewall_rules WHERE rule_id = $1', [ruleId]);
}

// Re-number priorities 1..n in the given order, atomically.
// Step 1 makes every priority negative so the UNIQUE(device_id, priority) rule can never clash mid-update.
async function reorder(deviceId, orderedIds) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE firewall_rules SET priority = -priority WHERE device_id = $1', [deviceId]);
    for (let i = 0; i < orderedIds.length; i += 1) {
      await client.query('UPDATE firewall_rules SET priority = $1 WHERE rule_id = $2 AND device_id = $3', [
        i + 1,
        orderedIds[i],
        deviceId,
      ]);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { listByDevice, nextPriority, priorityTaken, create, update, remove, reorder };
