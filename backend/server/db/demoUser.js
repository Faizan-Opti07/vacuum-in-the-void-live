// Creates (or refreshes) a demo learner who has finished every lab, lesson and case. For presentations.
//   DEMO_PASSWORD=... node db/demoUser.js        (a random password is made and printed when it is not set)
require('dotenv').config();
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const progressModel = require('../models/progressModel');
const { xp } = require('../services/labProgress');
const USERNAME = process.env.DEMO_USERNAME || 'demo_learner';
const EMAIL = process.env.DEMO_EMAIL || 'demo@vacuum-void.app';
// Question ids of each investigation (apps/web/src/features/cases/cases.ts)
const CASE_QUESTIONS = { 'midnight-breach': ['vector', 'password', 'pivot', 'exfil'], 'invoice-swap': ['domain', 'ip', 'folder', 'amount'], 'quiet-leaver': ['account', 'archive', 'channel', 'cleared'] };
const PASSWORD = process.env.DEMO_PASSWORD || `Demo-${crypto.randomBytes(5).toString('hex')}`;
(async () => {
  const hash = await bcrypt.hash(PASSWORD, 12);
  const { rows } = await pool.query(
    `INSERT INTO users (username, email, password_hash, show_on_leaderboard, country, timezone_offset)
     VALUES ($1, $2, $3, TRUE, 'PK', 300)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, show_on_leaderboard = TRUE, token_version = users.token_version + 1
     RETURNING user_id`, [USERNAME, EMAIL, hash]);
  const id = rows[0].user_id;
  await pool.query(`INSERT INTO token_ledger (user_id, amount, transaction_type, reference_id)
    SELECT $1, 1000, 'STARTER_GRANT', 'signup' WHERE NOT EXISTS (SELECT 1 FROM token_ledger WHERE user_id = $1 AND transaction_type = 'STARTER_GRANT')`, [id]);
  const now = Date.now(), day = 86_400_000, all = (group, entry) => Object.fromEntries(Object.keys(xp[group]).map((key) => [key, { ...entry, updatedAt: now }]));
  const activity = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [new Date(now - i * day).toISOString().slice(0, 10), 2 + (i * 7) % 5]));
  const doc = await progressModel.mergeAndSave(id, {
    labs: all('labs', { completed: [0, 1, 2, 3, 4], answered: true, earned: true }),
    lessons: all('lessons', { step: 0, done: true }),
    cases: Object.fromEntries(Object.entries(CASE_QUESTIONS).map(([key, solved]) => [key, { solved, done: true, updatedAt: now }])),
    guides: {}, pledgedAt: now - 30 * day, activity,
  });
  const { rows: [p] } = await pool.query('SELECT lab_xp, rooms_done FROM lab_progress WHERE user_id = $1', [id]);
  console.log(`Demo learner ready: ${Object.keys(doc.labs).length} labs, ${p.rooms_done} rooms done, ${p.lab_xp} XP`);
  console.log(`  email:    ${EMAIL}\n  password: ${PASSWORD}`);
  await pool.end();
})().catch((err) => { console.error(err.message); process.exit(1); });
