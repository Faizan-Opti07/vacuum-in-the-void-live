const { randomInt } = require('node:crypto');
const pool = require('../config/db');

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no letters that look alike
const newProof = () => `VITV-${Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('')}`;

/** What every visitor may see. The username is public on the leaderboard too; the email never leaves the server. */
const PUBLIC = 'e.user_id AS id, u.username, e.full_name, e.headline, e.company, e.years, e.skills, e.bio, e.profile_url, e.is_sample, e.reviewed_at AS verified_at';

/** A session that is over by the clock is over, also when nobody pressed "end". An hour is left for a late start. */
const OPEN = "(s.status = 'planned' OR s.status = 'live' AND s.live_at > NOW() - INTERVAL '6 minutes') AND s.starts_at + make_interval(mins => s.minutes + 60) > NOW()";

async function listVerified() {
  const { rows } = await pool.query(
    `SELECT ${PUBLIC}, (SELECT COUNT(*)::int FROM expert_sessions s WHERE s.expert_id = e.user_id AND s.status = 'ended') AS sessions_held
       FROM experts e JOIN users u USING (user_id) WHERE e.status = 'verified' ORDER BY e.reviewed_at, e.user_id LIMIT 200`);
  return rows;
}

const OWN = 'user_id AS id, full_name, headline, company, years, skills, bio, profile_url, proof_code, status, review_note, reviewed_at';
async function findOwn(userId) {
  const { rows } = await pool.query(`SELECT ${OWN} FROM experts WHERE user_id = $1`, [userId]);
  return rows[0] ?? null;
}
async function isVerified(userId, db = pool) {
  const { rowCount } = await db.query("SELECT 1 FROM experts WHERE user_id = $1 AND status = 'verified'", [userId]);
  return rowCount > 0;
}

/**
 * Applies, or changes the own profile. Who somebody is (name, job, company, years, profile page) was checked by an admin, so
 * changing it needs a new check with a new code. Skills and the text about the work can change freely.
 */
async function save(userId, p) {
  const { rows } = await pool.query(
    `INSERT INTO experts AS e (user_id, full_name, headline, company, years, skills, bio, profile_url, proof_code)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (user_id) DO UPDATE SET
       full_name = EXCLUDED.full_name, headline = EXCLUDED.headline, company = EXCLUDED.company, years = EXCLUDED.years,
       skills = EXCLUDED.skills, bio = EXCLUDED.bio, profile_url = EXCLUDED.profile_url, version = e.version + 1,
       (status, proof_code, review_note, reviewed_at, reviewed_by) = (
         SELECT CASE WHEN keep THEN e.status ELSE 'pending' END,
                CASE WHEN keep OR e.status = 'pending' AND e.profile_url = EXCLUDED.profile_url THEN e.proof_code ELSE EXCLUDED.proof_code END,
                CASE WHEN keep THEN e.review_note END, CASE WHEN keep THEN e.reviewed_at END, CASE WHEN keep THEN e.reviewed_by END
           FROM (SELECT e.status = 'verified' AND (e.full_name, e.headline, e.company, e.years, e.profile_url)
                        IS NOT DISTINCT FROM (EXCLUDED.full_name, EXCLUDED.headline, EXCLUDED.company, EXCLUDED.years, EXCLUDED.profile_url) AS keep) k)
     RETURNING ${OWN}`,
    [userId, p.full_name, p.headline, p.company, p.years, p.skills, p.bio, p.profile_url, newProof()]);
  return rows[0];
}
async function remove(userId) {
  const { rowCount } = await pool.query('DELETE FROM experts WHERE user_id = $1', [userId]);
  return rowCount > 0;
}

/** For admins: who is waiting first, then everybody who was checked. */
async function listForReview() {
  const { rows } = await pool.query(
    `SELECT ${PUBLIC}, e.status, e.proof_code, e.version, e.review_note, e.created_at, a.username AS reviewed_by
       FROM experts e JOIN users u USING (user_id) LEFT JOIN users a ON a.user_id = e.reviewed_by
      ORDER BY (e.status = 'pending') DESC, e.created_at LIMIT 200`);
  return rows;
}
/** `version` is the one the admin looked at: if the person changed the profile in the meantime, nothing happens. */
async function review(expertId, adminId, { verified, note, version }) {
  const { rows } = await pool.query(
    `UPDATE experts SET status = $3, review_note = NULLIF($4, ''), reviewed_by = $2, reviewed_at = NOW()
      WHERE user_id = $1 AND version = $5 RETURNING user_id AS id, status`,
    [expertId, adminId, verified ? 'verified' : 'rejected', note, version]);
  return rows[0] ?? null;
}

const SESSION = `s.session_id AS id, s.title, s.about, s.starts_at, s.minutes, s.seats, s.status,
  (SELECT COUNT(*)::int FROM session_seats t WHERE t.session_id = s.session_id) AS taken,
  json_build_object('id', e.user_id, 'full_name', e.full_name, 'headline', e.headline, 'company', e.company, 'is_sample', e.is_sample) AS expert`;

/** Everything that is live or planned. `mine` tells whether this visitor has a seat. */
async function listSessions(userId = null) {
  const { rows } = await pool.query(
    `SELECT ${SESSION}, EXISTS (SELECT 1 FROM session_seats t WHERE t.session_id = s.session_id AND t.user_id = $1) AS mine
       FROM expert_sessions s JOIN experts e ON e.user_id = s.expert_id
      WHERE e.status = 'verified' AND ${OPEN} ORDER BY (s.status = 'live') DESC, s.starts_at LIMIT 100`, [userId]);
  return rows;
}
async function findSession(sessionId) {
  const { rows } = await pool.query(
    `SELECT ${SESSION}, (${OPEN}) AS open FROM expert_sessions s JOIN experts e ON e.user_id = s.expert_id
      WHERE s.session_id = $1 AND e.status = 'verified'`, [sessionId]);
  return rows[0] ?? null;
}
const MOST_PLANNED = 10;
async function createSession(expertId, { title, about, starts_at: at, minutes, seats }) {
  const { rows } = await pool.query(
    `INSERT INTO expert_sessions (expert_id, title, about, starts_at, minutes, seats)
     SELECT $1, $2, $3, COALESCE($4::timestamptz, NOW()), $5, $6
      WHERE (SELECT COUNT(*) FROM expert_sessions s WHERE s.expert_id = $1 AND ${OPEN}) < ${MOST_PLANNED}
     RETURNING session_id AS id`, [expertId, title, about, at ?? null, minutes, seats]);
  return rows[0] ?? null;
}
async function cancelSession(sessionId, expertId) {
  const { rowCount } = await pool.query("UPDATE expert_sessions SET status = 'cancelled' WHERE session_id = $1 AND expert_id = $2 AND status = 'planned'", [sessionId, expertId]);
  return rowCount > 0;
}
const setStatus = (sessionId, status) => pool.query("UPDATE expert_sessions SET status = $2, live_at = NOW() WHERE session_id = $1 AND status IN ('planned','live')", [sessionId, status]);
const stillLive = (sessionIds) => pool.query("UPDATE expert_sessions SET live_at = NOW() WHERE session_id = ANY($1) AND status = 'live'", [sessionIds]);

/** 'ok', 'full' or 'gone'. The session row is locked, so the last seat cannot be given away twice. */
async function takeSeat(sessionId, userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT s.seats, s.expert_id FROM expert_sessions s JOIN experts e ON e.user_id = s.expert_id
        WHERE s.session_id = $1 AND e.status = 'verified' AND ${OPEN} FOR UPDATE OF s`, [sessionId]);
    let result = 'gone';
    if (rows[0] && rows[0].expert_id !== userId) {
      const seats = await client.query('SELECT user_id FROM session_seats WHERE session_id = $1', [sessionId]);
      if (seats.rows.some((row) => row.user_id === userId)) result = 'ok';
      else if (seats.rowCount >= rows[0].seats) result = 'full';
      else { await client.query('INSERT INTO session_seats (session_id, user_id) VALUES ($1, $2)', [sessionId, userId]); result = 'ok'; }
    }
    await client.query('COMMIT');
    return result;
  } catch (err) { await client.query('ROLLBACK'); throw err; } finally { client.release(); }
}
const giveSeat = (sessionId, userId) => pool.query('DELETE FROM session_seats WHERE session_id = $1 AND user_id = $2', [sessionId, userId]);

/** XP of people who chose to be on the leaderboard. Everybody else is left out. */
async function listedXp(userId) {
  const { rows } = await pool.query('SELECT COALESCE(p.lab_xp, 0) AS xp FROM users u LEFT JOIN lab_progress p USING (user_id) WHERE u.user_id = $1 AND u.show_on_leaderboard', [userId]);
  return rows[0]?.xp ?? null;
}

module.exports = { listVerified, findOwn, isVerified, save, remove, listForReview, review, listSessions, findSession, createSession, cancelSession, setStatus, stillLive, takeSeat, giveSeat, listedXp };
