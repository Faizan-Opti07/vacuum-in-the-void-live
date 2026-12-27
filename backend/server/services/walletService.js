// Token ledger: balance = SUM(amount). The ledger is append-only; the user row is locked
// (SELECT ... FOR UPDATE) during purchases so tokens can never be double-spent.
const pool = require('../config/db');
const { COURSES, findCourse } = require('./courseCatalog');
const httpError = require('../utils/httpError');

async function getBalance(db, userId) {
  const { rows } = await db.query('SELECT COALESCE(SUM(amount), 0)::int AS balance FROM token_ledger WHERE user_id = $1', [userId]);
  return rows[0].balance;
}

async function recentTransactions(userId, limit = 20) {
  const { rows } = await pool.query(
    `SELECT transaction_id, amount, transaction_type, reference_id, created_at
     FROM token_ledger WHERE user_id = $1 ORDER BY created_at DESC, transaction_id LIMIT $2`,
    [userId, limit]
  );
  return rows;
}

async function purchasedModuleIds(userId) {
  const { rows } = await pool.query(
    "SELECT reference_id FROM token_ledger WHERE user_id = $1 AND transaction_type = 'COURSE_BUY'", [userId]);
  return new Set(rows.map((r) => r.reference_id));
}

async function listCourses(userId) {
  const [owned, balance] = await Promise.all([purchasedModuleIds(userId), getBalance(pool, userId)]);
  return COURSES.map((c) => ({
    ...c,
    unlocked: c.free_core || owned.has(c.module_id),
    access: c.free_core ? 'FREE_CORE' : owned.has(c.module_id) ? 'PURCHASED' : 'LOCKED',
    can_afford: balance >= c.cost,
  }));
}

async function unlockCourse(userId, moduleId) {
  const course = findCourse(moduleId);
  if (!course) throw httpError(404, 'Module not found');
  if (course.free_core) {
    return { course, charged: 0, message: `${course.title} is a core module: always free, nothing charged.` };
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT user_id FROM users WHERE user_id = $1 FOR UPDATE', [userId]); // serialises purchases
    const dup = await client.query(
      "SELECT 1 FROM token_ledger WHERE user_id = $1 AND transaction_type = 'COURSE_BUY' AND reference_id = $2",
      [userId, course.module_id]);
    if (dup.rowCount) throw httpError(409, `${course.module_id} is already unlocked`);

    const balance = await getBalance(client, userId);
    if (balance < course.cost) {
      throw httpError(402, `Not enough tokens: ${course.module_id} costs ${course.cost}, you have ${balance}. Earn tokens with the daily mission. Core modules stay free.`);
    }
    await client.query(
      "INSERT INTO token_ledger (user_id, amount, transaction_type, reference_id) VALUES ($1, $2, 'COURSE_BUY', $3)",
      [userId, -course.cost, course.module_id]);
    await client.query('COMMIT');
    return { course, charged: course.cost, balance_after: balance - course.cost, message: `${course.title} unlocked.` };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { getBalance, recentTransactions, listCourses, unlockCourse };
