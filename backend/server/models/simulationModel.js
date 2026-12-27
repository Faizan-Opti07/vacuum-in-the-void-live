const pool = require('../config/db');

async function insertRun(client, r) {
  const { rows } = await client.query(
    `INSERT INTO simulations (network_id, user_id, attacker_device_id, target_device_id, attack_type,
        reachability_passed, vulnerability_matched, exploit_succeeded, final_result, attack_params, security_score)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11) RETURNING simulation_id, created_at`,
    [r.networkId, r.userId, r.attackerId, r.targetId, r.attackType, r.reachability, r.vulnerability,
      r.exploit, r.finalResult, JSON.stringify(r.params || {}), r.score]
  );
  return rows[0];
}

async function insertSteps(client, simulationId, steps) {
  if (!steps.length) return;
  const values = [];
  const placeholders = steps.map((s, i) => {
    const b = i * 5;
    values.push(simulationId, s.step_number, s.device_id, s.action_taken, s.details);
    return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5})`;
  });
  await client.query(
    `INSERT INTO simulation_steps (simulation_id, step_number, current_device_id, action_taken, details)
     VALUES ${placeholders.join(',')}`,
    values
  );
}

const setDeviceStatus = (client, deviceId, status) =>
  client.query('UPDATE devices SET security_status = $1 WHERE device_id = $2', [status, deviceId]);

const setNetworkScore = (client, networkId, score) =>
  client.query('UPDATE networks SET security_score = $1 WHERE network_id = $2', [score, networkId]);

async function listByUser(userId, { limit, offset, networkId }) {
  const params = [userId];
  let where = 'WHERE s.user_id = $1';
  if (networkId) { params.push(networkId); where += ` AND s.network_id = $${params.length}`; }
  const total = (await pool.query(`SELECT COUNT(*)::int AS n FROM simulations s ${where}`, params)).rows[0].n;
  params.push(limit, offset);
  const { rows } = await pool.query(
    `SELECT s.simulation_id, s.network_id, n.name AS network_name, s.attack_type, s.final_result, s.security_score,
            s.created_at, a.device_name AS attacker_name, t.device_name AS target_name
     FROM simulations s
     JOIN networks n ON n.network_id = s.network_id
     JOIN devices a ON a.device_id = s.attacker_device_id
     JOIN devices t ON t.device_id = s.target_device_id
     ${where} ORDER BY s.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { total, rows };
}

async function getById(simulationId, userId) {
  const { rows } = await pool.query(
    `SELECT s.*, n.name AS network_name, a.device_name AS attacker_name, host(a.ip_address) AS attacker_ip,
            t.device_name AS target_name, host(t.ip_address) AS target_ip
     FROM simulations s
     JOIN networks n ON n.network_id = s.network_id
     JOIN devices a ON a.device_id = s.attacker_device_id
     JOIN devices t ON t.device_id = s.target_device_id
     WHERE s.simulation_id = $1 AND s.user_id = $2`,
    [simulationId, userId]
  );
  return rows[0] || null;
}

async function getSteps(simulationId) {
  const { rows } = await pool.query(
    `SELECT st.step_number, st.current_device_id AS device_id, d.device_name, st.action_taken, st.details
     FROM simulation_steps st LEFT JOIN devices d ON d.device_id = st.current_device_id
     WHERE st.simulation_id = $1 ORDER BY st.step_number`,
    [simulationId]
  );
  return rows;
}

async function remove(simulationId) {
  await pool.query('DELETE FROM simulations WHERE simulation_id = $1', [simulationId]);
}

async function resetDeviceStatuses(networkId) {
  const { rowCount } = await pool.query(
    "UPDATE devices SET security_status = 'SECURE' WHERE network_id = $1 AND security_status <> 'SECURE'",
    [networkId]
  );
  return rowCount;
}

module.exports = { insertRun, insertSteps, setDeviceStatus, setNetworkScore, listByUser, getById, getSteps, remove, resetDeviceStatuses };
