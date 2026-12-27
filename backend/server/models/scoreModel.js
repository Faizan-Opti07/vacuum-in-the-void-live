const pool = require('../config/db');

async function saveScore(networkId, score) {
  await pool.query('UPDATE networks SET security_score = $1 WHERE network_id = $2', [score, networkId]);
}

module.exports = { saveScore };
