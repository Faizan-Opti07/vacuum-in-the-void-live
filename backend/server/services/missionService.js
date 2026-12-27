// Daily mission loop: 4 tasks (+XP each); finishing all 4 grants +50 tokens and extends the streak.
// "Today" is the learner's LOCAL calendar day (users.timezone_offset = minutes from UTC).
const pool = require('../config/db');
const cache = require('./cache');
const httpError = require('../utils/httpError');

const TASKS = [
  { id: 'lesson', title: '5-minute visual lesson', xp: 20 },
  { id: 'lab', title: 'Interactive NetPathSim lab (run a simulation)', xp: 40 },
  { id: 'ctf', title: 'Firewall defense challenge (stop an attack)', xp: 50 },
  { id: 'quiz', title: 'Mastery exit quiz (score 80% or more)', xp: 20 },
];
const MISSION_TOKENS = 50;
const QUIZ_PASS = 80;
const QUIZ_COOLDOWN_SECONDS = 600; // retry after 10 minutes (UC-06 alternative flow 5a)
const TIERS = [['advanced', 1000], ['intermediate', 300], ['beginner', 0]];
const TIER_RANK = { beginner: 0, intermediate: 1, advanced: 2 };

const tierForXp = (xp) => TIERS.find(([, min]) => xp >= min)[0];
const DAY = 86400000;
const localDate = (offsetMinutes, now = Date.now()) => new Date(now + offsetMinutes * 60000).toISOString().slice(0, 10);
const addDays = (dateStr, n) => new Date(Date.parse(`${dateStr}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const dayRangeUtc = (dateStr, offsetMinutes) => {
  const start = Date.parse(`${dateStr}T00:00:00Z`) - offsetMinutes * 60000;
  return [new Date(start), new Date(start + DAY)];
};

// Streak after completing today's mission
const nextStreak = (last, today, current) => (last === today ? current : last === addDays(today, -1) ? current + 1 : 1);
// Streak to DISPLAY (a missed day shows 0; XP and tokens are never touched)
const effectiveStreak = (last, today, current) => (!last ? 0 : last === today || last === addDays(today, -1) ? current : 0);

async function awardXp(client, userId, amount) {
  const { rows } = await client.query(
    'UPDATE users SET lifetime_xp = lifetime_xp + $2 WHERE user_id = $1 RETURNING lifetime_xp, unlocked_tier', [userId, amount]);
  const { lifetime_xp: xp, unlocked_tier: current } = rows[0];
  const tier = tierForXp(xp);
  if (TIER_RANK[tier] > TIER_RANK[current]) {
    await client.query('UPDATE users SET unlocked_tier = $2 WHERE user_id = $1', [userId, tier]);
    return { lifetime_xp: xp, unlocked_tier: tier, tier_upgraded: true };
  }
  return { lifetime_xp: xp, unlocked_tier: current, tier_upgraded: false };
}

async function cooldownLeft(userId) {
  const cd = await cache.get(`quizcooldown:${userId}`);
  return cd ? Math.max(1, Math.ceil((cd.until - Date.now()) / 1000)) : 0;
}

async function getDaily(userId) {
  const { rows } = await pool.query(
    'SELECT timezone_offset, streak_count, last_mission_date::text AS last_date, lifetime_xp, unlocked_tier FROM users WHERE user_id = $1', [userId]);
  const u = rows[0];
  const today = localDate(u.timezone_offset);
  const done = await pool.query('SELECT task_id FROM daily_progress WHERE user_id = $1 AND mission_date = $2', [userId, today]);
  const doneSet = new Set(done.rows.map((r) => r.task_id));
  const tasks = TASKS.map((t) => ({ ...t, completed: doneSet.has(t.id) }));
  return {
    date: today, tasks, all_done: tasks.every((t) => t.completed), reward_tokens: MISSION_TOKENS,
    streak: effectiveStreak(u.last_date, today, u.streak_count), lifetime_xp: u.lifetime_xp, unlocked_tier: u.unlocked_tier,
    quiz_retry_in_seconds: await cooldownLeft(userId),
  };
}

async function completeTask(userId, taskId, { score } = {}) {
  const task = TASKS.find((t) => t.id === taskId);
  if (!task) throw httpError(404, `Unknown task. Use one of: ${TASKS.map((t) => t.id).join(', ')}`);

  if (task.id === 'quiz') {
    const wait = await cooldownLeft(userId);
    if (wait) throw httpError(429, `Review the lesson first. You can retry the quiz in ${wait} seconds.`);
    if (typeof score !== 'number') throw httpError(400, 'Send the quiz result as { "score": 0-100 }');
    if (score < QUIZ_PASS) {
      await cache.set(`quizcooldown:${userId}`, { until: Date.now() + QUIZ_COOLDOWN_SECONDS * 1000 }, QUIZ_COOLDOWN_SECONDS);
      throw httpError(400, `Score ${score}% is below ${QUIZ_PASS}%. Read the remedial explanations and retry in 10 minutes.`);
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT timezone_offset, streak_count, last_mission_date::text AS last_date FROM users WHERE user_id = $1 FOR UPDATE', [userId]);
    const u = rows[0];
    const today = localDate(u.timezone_offset);

    const already = await client.query('SELECT 1 FROM daily_progress WHERE user_id = $1 AND mission_date = $2 AND task_id = $3', [userId, today, task.id]);
    if (already.rowCount) throw httpError(409, `Task "${task.id}" is already completed today`);

    // Evidence from real activity (anti-cheat): the lab and the defense challenge need a saved simulation today
    if (task.id === 'lab' || task.id === 'ctf') {
      const [from, to] = dayRangeUtc(today, u.timezone_offset);
      const extra = task.id === 'ctf' ? "AND final_result = 'BLOCKED'" : '';
      const ev = await client.query(
        `SELECT 1 FROM simulations WHERE user_id = $1 AND created_at >= $2 AND created_at < $3 ${extra} LIMIT 1`, [userId, from, to]);
      if (!ev.rowCount) {
        throw httpError(400, task.id === 'lab'
          ? 'No saved simulation found today. Run an attack simulation in the lab first.'
          : 'No BLOCKED simulation found today. Fix your firewall so an attack is stopped, then run it again.');
      }
    }

    await client.query('INSERT INTO daily_progress (user_id, mission_date, task_id, xp_awarded) VALUES ($1,$2,$3,$4)', [userId, today, task.id, task.xp]);
    const xp = await awardXp(client, userId, task.xp);

    const count = (await client.query('SELECT COUNT(*)::int AS n FROM daily_progress WHERE user_id = $1 AND mission_date = $2', [userId, today])).rows[0].n;
    const out = { task: task.id, xp_awarded: task.xp, ...xp, tasks_done_today: count, tasks_total: TASKS.length, mission_complete: false };
    if (count === TASKS.length) {
      const streak = nextStreak(u.last_date, today, u.streak_count);
      await client.query('UPDATE users SET streak_count = $2, last_mission_date = $3 WHERE user_id = $1', [userId, streak, today]);
      await client.query("INSERT INTO token_ledger (user_id, amount, transaction_type, reference_id) VALUES ($1, $2, 'MISSION_REWARD', $3)", [userId, MISSION_TOKENS, `daily:${today}`]);
      Object.assign(out, { mission_complete: true, tokens_awarded: MISSION_TOKENS, streak });
    }
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { TASKS, getDaily, completeTask, nextStreak, effectiveStreak, localDate, addDays, dayRangeUtc, tierForXp, awardXp };
