const pool = require('../config/db');

const PUBLIC_COLS =
  'user_id, username, email, role, timezone_offset, unlocked_tier, lifetime_xp, streak_count, created_at, show_on_leaderboard, country, region';

// token_version is needed to sign a token, but is never sent to the browser
const SESSION_COLS = `${PUBLIC_COLS}, token_version`;

// Drops every private column from a full users row
const toPublic = ({ password_hash, recovery_hash, token_version, ...user }) => user; // eslint-disable-line no-unused-vars

async function findByEmail(email) {
  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  return rows[0] || null;
}

async function findByUsername(username) {
  const { rows } = await pool.query('SELECT user_id FROM users WHERE username = $1', [username]);
  return rows[0] || null;
}

async function findById(userId) {
  const { rows } = await pool.query(`SELECT ${PUBLIC_COLS} FROM users WHERE user_id = $1`, [userId]);
  return rows[0] || null;
}

// Creates the user AND the 1000-token starter grant in ONE atomic transaction.
async function createWithStarterGrant({ username, email, passwordHash, timezoneOffset = 0, recoveryHash = null }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO users (username, email, password_hash, timezone_offset, recovery_hash)
       VALUES ($1, $2, $3, $4, $5) RETURNING ${PUBLIC_COLS}`,
      [username, email, passwordHash, timezoneOffset, recoveryHash]
    );
    const user = rows[0];
    await client.query(
      `INSERT INTO token_ledger (user_id, amount, transaction_type, reference_id)
       VALUES ($1, 1000, 'STARTER_GRANT', 'signup')`,
      [user.user_id]
    );
    await client.query('COMMIT');
    return user;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getTokenBalance(userId) {
  const { rows } = await pool.query(
    'SELECT COALESCE(SUM(amount), 0)::int AS balance FROM token_ledger WHERE user_id = $1',
    [userId]
  );
  return rows[0].balance;
}

async function getTokenVersion(userId) {
  const { rows } = await pool.query('SELECT token_version FROM users WHERE user_id = $1', [userId]);
  return rows.length ? rows[0].token_version : null; // null = account deleted
}

/** The same for several people at once: a Map from user id to version. Deleted accounts are missing. */
async function getTokenVersions(userIds) {
  const { rows } = await pool.query('SELECT user_id, token_version FROM users WHERE user_id = ANY($1::uuid[])', [userIds]);
  return new Map(rows.map((row) => [row.user_id, row.token_version]));
}

async function getPasswordHash(userId) {
  const { rows } = await pool.query('SELECT password_hash FROM users WHERE user_id = $1', [userId]);
  return rows[0]?.password_hash ?? null;
}

async function setPassword(userId, passwordHash) {
  const { rows } = await pool.query(
    `UPDATE users SET password_hash = $2, token_version = token_version + 1 WHERE user_id = $1 RETURNING ${SESSION_COLS}`,
    [userId, passwordHash]
  );
  return rows[0] || null;
}

// Checks and replaces the code in ONE statement, so the same code can never be used twice.
async function recover({ email, recoveryHash, passwordHash, nextRecoveryHash }) {
  const { rows } = await pool.query(
    `UPDATE users SET password_hash = $3, recovery_hash = $4, token_version = token_version + 1
      WHERE email = $1 AND recovery_hash = $2 RETURNING ${SESSION_COLS}`,
    [email, recoveryHash, passwordHash, nextRecoveryHash]
  );
  return rows[0] || null;
}

const setRecoveryHash = (userId, hash) => pool.query('UPDATE users SET recovery_hash = $2 WHERE user_id = $1', [userId, hash]);

async function setProfile(userId, { showOnLeaderboard, country, region }) {
  const { rows } = await pool.query(
    `UPDATE users SET show_on_leaderboard = $2, country = $3, region = $4 WHERE user_id = $1 RETURNING ${PUBLIC_COLS}`,
    [userId, showOnLeaderboard, country, region]);
  return rows[0] || null;
}

const remove = (userId) => pool.query('DELETE FROM users WHERE user_id = $1', [userId]);

module.exports = {
  toPublic, findByEmail, findByUsername, findById, createWithStarterGrant, getTokenBalance,
  getTokenVersion, getTokenVersions, getPasswordHash, setPassword, recover, setRecoveryHash, setProfile, remove,
};
