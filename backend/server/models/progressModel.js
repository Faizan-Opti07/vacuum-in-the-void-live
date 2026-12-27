const pool = require('../config/db');
const labProgress = require('../services/labProgress');

// Merge what one device sent with what is stored. The user row is locked, so two devices saving at the
// same moment take turns (also on the very first save, when there is no progress row to lock yet).
// Returns null if the account no longer exists.
async function mergeAndSave(userId, incoming) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const user = await client.query('SELECT 1 FROM users WHERE user_id = $1 FOR UPDATE', [userId]);
    if (!user.rowCount) { await client.query('ROLLBACK'); return null; }
    const { rows } = await client.query('SELECT document FROM lab_progress WHERE user_id = $1', [userId]);
    const merged = labProgress.merge(rows[0]?.document ?? labProgress.empty(), incoming);
    const { labXp, roomsDone } = labProgress.totals(merged);
    await client.query(
      `INSERT INTO lab_progress (user_id, document, lab_xp, rooms_done, pledged_at) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE
         SET document = EXCLUDED.document, lab_xp = EXCLUDED.lab_xp, rooms_done = EXCLUDED.rooms_done, pledged_at = EXCLUDED.pledged_at, updated_at = NOW()`,
      [userId, JSON.stringify(merged), labXp, roomsDone, merged.pledgedAt ? new Date(merged.pledgedAt) : null]
    );
    await client.query('COMMIT');
    return merged;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function find(userId) {
  const { rows } = await pool.query('SELECT document FROM lab_progress WHERE user_id = $1', [userId]);
  return rows[0]?.document ?? labProgress.empty();
}

// Only learners who switched it on. No emails or ids leave the server.
// `country` and `region` are optional: without them this is the world ranking.
async function leaderboard({ country = null, region = null } = {}, limit = 50) {
  const { rows } = await pool.query(
    `SELECT u.username, COALESCE(p.lab_xp, 0) AS xp, COALESCE(p.rooms_done, 0) AS rooms, u.country, u.region
       FROM users u LEFT JOIN lab_progress p USING (user_id)
      WHERE u.show_on_leaderboard AND ($1::text IS NULL OR u.country = $1) AND ($2::text IS NULL OR u.region = $2)
      ORDER BY xp DESC, u.username LIMIT $3`,
    [country, region, limit]
  );
  return rows;
}

// Countries against each other, or the regions of one country.
async function areas(country = null) {
  const column = country ? 'u.region' : 'u.country'; // fixed text, never user input
  const { rows } = await pool.query(
    `SELECT ${column} AS code, COUNT(*)::int AS learners, COALESCE(SUM(p.lab_xp), 0)::int AS xp
       FROM users u LEFT JOIN lab_progress p USING (user_id)
      WHERE u.show_on_leaderboard AND ${column} IS NOT NULL AND ($1::text IS NULL OR u.country = $1)
      GROUP BY ${column} ORDER BY xp DESC, code`,
    [country]
  );
  return rows;
}

module.exports = { mergeAndSave, find, leaderboard, areas };
