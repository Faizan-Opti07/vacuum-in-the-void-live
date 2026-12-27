// Run with:  npm test   (needs DATABASE_URL and npm run db:init first)
// Makes its own accounts and deletes them again; it never touches other data.
require('dotenv').config({ quiet: true });
process.env.JWT_SECRET ||= 'only-for-tests';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const jwt = require('jsonwebtoken');
const app = require('../app');
const pool = require('../config/db');

const run = randomBytes(4).toString('hex');
const made = [];
let server, base;

before(async () => {
  server = app.listen(0);
  await new Promise((ready) => { server.once('listening', ready); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  await pool.query('DELETE FROM users WHERE email = ANY($1)', [made]);
  server.close();
  await pool.end();
});

let caller = 0;
async function call(method, path, { body, token } = {}) {
  caller += 1; // a new address each time, so the login limiter does not stop the tests
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `198.51.100.${caller % 250}`, ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
}

async function signUp(name) {
  const account = { username: `${name}_${run}`, email: `${name}_${run}@vitv.test`, password: 'first password' };
  made.push(account.email);
  const res = await call('POST', '/auth/register', { body: account });
  assert.equal(res.status, 201);
  return { ...account, token: res.data.token, code: res.data.recovery_code, id: res.data.user.user_id };
}

const doc = (part) => ({ labs: {}, lessons: {}, cases: {}, activity: {}, ...part });
const lab = (updatedAt, earned = true) => ({ completed: earned ? [0, 1, 2, 3, 4] : [0], answered: earned, earned, updatedAt });

test('private columns never leave the server', async () => {
  const a = await signUp('private');
  const login = await call('POST', '/auth/login', { body: a });
  const me = await call('GET', '/auth/me', { token: a.token });
  for (const user of [login.data.user, me.data]) {
    for (const column of ['password_hash', 'recovery_hash', 'token_version']) assert.ok(!(column in user), column);
    assert.equal(user.show_on_leaderboard, false);
  }
  assert.equal(me.data.token_balance, 1000);
});

test('progress from two devices is merged and XP is worked out by the server', async () => {
  const a = await signUp('merge');
  await call('PUT', '/progress', { token: a.token, body: doc({ labs: { 'build-a-dmz': lab(20) }, activity: { '2026-01-01': 3 } }) });
  const res = await call('PUT', '/progress', { token: a.token, body: doc({ labs: { 'build-a-dmz': lab(10, false), 'web-pentest': lab(5) }, activity: { '2026-01-01': 1 } }) });
  assert.equal(res.data.labs['build-a-dmz'].earned, true);
  assert.equal(res.data.activity['2026-01-01'], 3);
  const { rows } = await pool.query('SELECT p.lab_xp, p.rooms_done, u.lifetime_xp, u.unlocked_tier FROM lab_progress p JOIN users u USING (user_id) WHERE user_id = $1', [a.id]);
  assert.deepEqual(rows[0], { lab_xp: 850, rooms_done: 2, lifetime_xp: 0, unlocked_tier: 'beginner' });
});

test('guide notes and the ethics pledge are saved, and an older website does not remove them', async () => {
  const a = await signUp('guide');
  const note = { tried: ['I ran ls first', '', ''], nudge: [true, false, false], answer: [false, false, false], updatedAt: 5 };
  await call('PUT', '/progress', { token: a.token, body: doc({ guides: { 'web-pentest': note }, pledgedAt: 1700000000000 }) });
  const res = await call('PUT', '/progress', { token: a.token, body: doc() });
  assert.deepEqual(res.data.guides['web-pentest'], note);
  const { rows } = await pool.query('SELECT pledged_at FROM lab_progress WHERE user_id = $1', [a.id]);
  assert.equal(rows[0].pledged_at.getTime(), 1700000000000);
  assert.equal((await call('PUT', '/progress', { token: a.token, body: doc({ guides: { nonsense: note } }) })).status, 400);
});

test('devices saving at the same moment do not lose work, even the first time', async () => {
  const a = await signUp('race');
  const ids = ['build-a-dmz', 'web-pentest', 'subnetting-lab', 'malware-triage', 'threat-hunting', 'secure-coding'];
  await Promise.all(ids.map((id) => call('PUT', '/progress', { token: a.token, body: doc({ labs: { [id]: lab(1) } }) })));
  const res = await call('PUT', '/progress', { token: a.token, body: doc() });
  assert.deepEqual(Object.keys(res.data.labs).sort(), [...ids].sort());
});

test('unknown labs, bad shapes and missing tokens are refused', async () => {
  const a = await signUp('bad');
  assert.equal((await call('PUT', '/progress', { token: a.token, body: doc({ labs: { 'free-xp': lab(1) } }) })).status, 400);
  assert.equal((await call('PUT', '/progress', { token: a.token, body: doc({ labs: { constructor: lab(1) } }) })).status, 400);
  assert.equal((await call('PUT', '/progress', { token: a.token, body: {} })).status, 400);
  assert.equal((await call('PUT', '/progress', { body: doc() })).status, 401);
});

test('the leaderboard shows only learners who chose it, and nothing private', async () => {
  const [a, b] = [await signUp('shown'), await signUp('hidden')];
  for (const user of [a, b]) await call('PUT', '/progress', { token: user.token, body: doc({ labs: { 'threat-hunting': lab(1), 'incident-response': lab(1) } }) });
  const changed = await call('PATCH', '/auth/me', { token: a.token, body: { show_on_leaderboard: true } });
  assert.equal(changed.data.show_on_leaderboard, true);
  const { data } = await call('GET', '/leaderboard');
  assert.deepEqual(data.find((row) => row.username === a.username), { username: a.username, xp: 1600, rooms: 2, country: null, region: null });
  assert.ok(!data.some((row) => row.username === b.username));
});

test('learners are ranked by country and region', async () => {
  const [a, b] = [await signUp('punjab'), await signUp('sindh')];
  const regions = Object.keys(require('../services/regions.json').regions.PK);
  await call('PUT', '/progress', { token: a.token, body: doc({ labs: { 'lan-builder': lab(1) } }) });
  for (const [user, region] of [[a, regions[0]], [b, regions[1]]]) {
    const res = await call('PATCH', '/auth/me', { token: user.token, body: { show_on_leaderboard: true, country: 'PK', region } });
    assert.equal(res.data.region, region);
  }
  const names = async (query) => (await call('GET', `/leaderboard${query}`)).data.map((row) => row.username);
  const inFirst = await names(`?country=PK&region=${regions[0]}`);
  assert.ok(inFirst.includes(a.username) && !inFirst.includes(b.username));
  const inCountry = await names('?country=PK');
  assert.ok(inCountry.includes(a.username) && inCountry.includes(b.username));
  const areas = (await call('GET', '/leaderboard/areas?country=PK')).data;
  assert.ok(areas.find((row) => row.code === regions[0]).xp >= 320);
  assert.ok((await call('GET', '/leaderboard/areas')).data.some((row) => row.code === 'PK' && row.learners >= 2));

  const patch = (body) => call('PATCH', '/auth/me', { token: a.token, body });
  assert.equal((await patch({ region: 'US-CA' })).errors[0].field, 'region');
  assert.equal((await patch({ country: 'XX' })).status, 400);
  assert.equal((await patch({})).status, 400);
  assert.equal((await patch({ country: 'AE' })).data.region, null); // a new country drops the old region
});

test('finishing the whole course gives one signed certificate, and nothing else', async () => {
  const { xp } = require('../services/labProgress');
  const a = await signUp('course');
  const issue = (name = 'Ayesha  Khan') => call('POST', '/certificates/course', { token: a.token, body: { name } });
  const all = (group, entry) => Object.fromEntries(Object.keys(xp[group]).map((id) => [id, entry]));
  const whole = doc({ labs: all('labs', lab(5)), lessons: all('lessons', { step: 3, done: true, updatedAt: 5 }), cases: all('cases', { solved: ['a'], done: true, updatedAt: 5 }) });

  assert.equal((await call('POST', '/certificates/course', { body: { name: 'Nobody' } })).status, 401);
  assert.equal((await issue()).status, 400); // nothing done
  const { 'threat-hunting': _left, ...labs } = whole.labs;
  await call('PUT', '/progress', { token: a.token, body: { ...whole, labs } });
  assert.match((await issue()).message, /missing: 1 lab\.$/);
  await call('PUT', '/progress', { token: a.token, body: whole });
  for (const name of ['', 'x', '<b>Ayesha</b>', 'a'.repeat(61)]) assert.equal((await issue(name)).status, 400, name);

  const answers = await Promise.all([issue(), issue(), issue()]); // an impatient learner
  assert.deepEqual(answers.map((res) => res.status).sort(), [201, 409, 409]);
  const id = answers.find((res) => res.status === 201).data.certificate_id;
  const check = async () => (await call('GET', `/verify/${id}`)).data;
  const real = await check();
  assert.equal(real.status, 'VALID');
  assert.equal(real.certificate.name, 'Ayesha Khan');
  assert.equal(real.certificate.student, a.username);
  assert.ok(!('practical_score' in real.certificate));

  const qr = await fetch(`${base}/certificates/${id}/qr.svg`);
  assert.equal(qr.status, 200);
  assert.match(qr.headers.get('content-type'), /svg/);
  assert.equal((await call('GET', '/certificates/VV-2026-NOBODY/qr.svg')).status, 404);

  const { rows } = await pool.query('SELECT lifetime_xp, unlocked_tier FROM users WHERE user_id = $1', [a.id]);
  assert.deepEqual(rows[0], { lifetime_xp: 0, unlocked_tier: 'beginner' });
  assert.equal((await call('GET', '/auth/me', { token: a.token })).data.token_balance, 1000);

  await pool.query(`UPDATE certificates SET canonical_payload = replace(canonical_payload, 'Ayesha', 'Somebody') WHERE certificate_id = $1`, [id]);
  assert.equal((await check()).status, 'TAMPERED');
});

test('a new password signs out every other session', async () => {
  const a = await signUp('password');
  const wrong = await call('POST', '/auth/password', { token: a.token, body: { current_password: 'nope', password: 'second password' } });
  assert.equal(wrong.errors[0].field, 'current_password');
  const res = await call('POST', '/auth/password', { token: a.token, body: { current_password: a.password, password: 'second password' } });
  assert.equal((await call('GET', '/auth/me', { token: a.token })).status, 401);
  assert.equal((await call('GET', '/auth/me', { token: res.data.token })).status, 200);
  assert.equal((await call('POST', '/auth/login', { body: a })).status, 401);
});

test('a recovery code works once, in any letter case, and is then replaced', async () => {
  const a = await signUp('recover');
  const body = { email: a.email, recovery_code: a.code.toLowerCase().replaceAll('-', ' '), password: 'second password' };
  assert.equal((await call('POST', '/auth/recover', { body: { ...body, recovery_code: 'AAAAA-AAAAA' } })).status, 401);
  assert.equal((await call('POST', '/auth/recover', { body: { ...body, email: 'nobody@vitv.test' } })).status, 401);
  const both = await Promise.all([call('POST', '/auth/recover', { body }), call('POST', '/auth/recover', { body })]);
  assert.deepEqual(both.map((res) => res.status).sort(), [200, 401]);
  const ok = both.find((res) => res.status === 200);
  assert.notEqual(ok.data.recovery_code, a.code);
  assert.equal((await call('GET', '/auth/me', { token: a.token })).status, 401);
  const fresh = await call('POST', '/auth/recovery-code', { token: ok.data.token, body: { password: 'second password' } });
  assert.equal((await call('POST', '/auth/recover', { body: { ...body, recovery_code: ok.data.recovery_code } })).status, 401);
  assert.equal((await call('POST', '/auth/recover', { body: { ...body, recovery_code: fresh.data.recovery_code } })).status, 200);
});

test('deleting an account needs the password and ends its session', async () => {
  const a = await signUp('delete');
  await call('PUT', '/progress', { token: a.token, body: doc({ labs: { 'build-a-dmz': lab(1) } }) });
  assert.equal((await call('DELETE', '/auth/me', { token: a.token, body: { password: 'nope' } })).status, 400);
  assert.equal((await call('DELETE', '/auth/me', { token: a.token, body: { password: a.password } })).status, 200);
  assert.equal((await call('GET', '/auth/me', { token: a.token })).status, 401);
  assert.equal((await call('PUT', '/progress', { token: a.token, body: doc() })).status, 401);
  assert.equal((await pool.query('SELECT 1 FROM lab_progress WHERE user_id = $1', [a.id])).rowCount, 0);
});

test('tokens made before this change still work; forged ones do not', async () => {
  const a = await signUp('oldtoken');
  const old = jwt.sign({ sub: a.id, role: 'student' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  assert.equal((await call('GET', '/networks', { token: old })).status, 200);
  assert.equal((await call('GET', '/networks', { token: jwt.sign({ sub: a.id, role: 'admin' }, 'wrong') })).status, 401);
});
