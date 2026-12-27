const { randomUUID } = require('node:crypto');
const pool = require('../config/db');

// `red` or `blue` is empty when that side was the computer. Saving the same match twice changes nothing.
const save = ({ id = randomUUID(), red = null, blue = null, level = null, battle, moves }) => pool.query(
  `INSERT INTO battles (battle_id, red_id, blue_id, level, winner, reason, rounds, stolen_gb, moves)
   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (battle_id) DO NOTHING`,
  [id, red, blue, level, battle.winner, battle.end, moves.length, battle.stolen, JSON.stringify(moves)]);

async function history(userId, limit = 30) {
  const { rows } = await pool.query(
    `SELECT b.battle_id AS id, CASE WHEN b.red_id = $1 THEN 'red' ELSE 'blue' END AS side, u.username AS opponent, b.level,
            b.winner, b.reason, b.rounds, b.stolen_gb, b.moves, b.played_at
       FROM battles b LEFT JOIN users u ON u.user_id = CASE WHEN b.red_id = $1 THEN b.blue_id ELSE b.red_id END
      WHERE b.red_id = $1 OR b.blue_id = $1 ORDER BY b.played_at DESC LIMIT $2`, [userId, limit]);
  const { rows: [totals] } = await pool.query(
    `SELECT COUNT(*)::int AS played, COUNT(*) FILTER (WHERE (winner = 'red') = (red_id IS NOT DISTINCT FROM $1))::int AS won
       FROM battles WHERE red_id = $1 OR blue_id = $1`, [userId]);
  return { ...totals, matches: rows };
}

module.exports = { save, history };
