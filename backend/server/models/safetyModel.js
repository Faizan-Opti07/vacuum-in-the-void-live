const pool = require('../config/db');

/** True when one of these two has blocked the other. */
async function isBlocked(a, b) {
  const { rowCount } = await pool.query(
    'SELECT 1 FROM user_blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)', [a, b]);
  return rowCount > 0;
}

const block = (blocker, blocked) => pool.query(
  'INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [blocker, blocked]);

async function unblock(blocker, blocked) {
  const { rowCount } = await pool.query('DELETE FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2', [blocker, blocked]);
  return rowCount > 0;
}

async function listBlocked(blocker) {
  const { rows } = await pool.query(
    'SELECT u.user_id, u.username, b.created_at FROM user_blocks b JOIN users u ON u.user_id = b.blocked_id WHERE b.blocker_id = $1 ORDER BY b.created_at DESC', [blocker]);
  return rows;
}

const report = ({ reporter, reported, lab, reason, chat }) => pool.query(
  'INSERT INTO team_reports (reporter_id, reported_id, lab, reason, chat) VALUES ($1, $2, $3, $4, $5)', [reporter, reported, lab, reason, JSON.stringify(chat)]);

async function listReports() {
  const { rows } = await pool.query(
    `SELECT r.report_id, a.username AS reporter, b.username AS reported, r.lab, r.reason, r.chat, r.created_at
       FROM team_reports r JOIN users a ON a.user_id = r.reporter_id JOIN users b ON b.user_id = r.reported_id
      ORDER BY r.created_at DESC LIMIT 200`);
  return rows;
}

module.exports = { isBlocked, block, unblock, listBlocked, report, listReports };
