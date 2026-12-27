// Constellation: experts, how they are checked, and their live sessions. Run with:  npm test
// Makes its own accounts and deletes them again; it never touches other data.
require('dotenv').config({ quiet: true });
process.env.JWT_SECRET ||= 'only-for-tests';
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { io: connect } = require('socket.io-client');
const app = require('../app');
const pool = require('../config/db');
const userModel = require('../models/userModel');
const { signToken } = require('../utils/token');
const { attachLive } = require('../live');
const { Stages } = require('../live/stages');

const run = randomBytes(4).toString('hex');
const made = [];
const open = [];
let server, live, url;
before(async () => {
  server = app.listen(0);
  await new Promise((ready) => { server.once('listening', ready); });
  live = attachLive(server);
  url = `http://127.0.0.1:${server.address().port}`;
});
afterEach(() => open.splice(0).forEach((socket) => socket.disconnect()));
after(async () => {
  await pool.query('DELETE FROM users WHERE user_id = ANY($1)', [made]);
  await live.close();
  server.close();
  await pool.end();
});

async function person(name, role = 'student') {
  const user = await userModel.createWithStarterGrant({ username: `${name}_${run}`, email: `${name}_${run}@vitv.test`, passwordHash: 'x' });
  if (role !== 'student') await pool.query('UPDATE users SET role = $2 WHERE user_id = $1', [user.user_id, role]);
  made.push(user.user_id);
  return { id: user.user_id, name: user.username, token: signToken({ ...user, role }) };
}
let caller = 0;
async function call(method, path, { by, body } = {}) {
  caller += 1;
  const res = await fetch(`${url}/api${path}`, { method, headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `198.51.101.${caller % 250}`, ...(by && { Authorization: `Bearer ${by.token}` }) }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
}
const profile = (part) => ({ full_name: 'Test Person', headline: 'SOC Lead', company: 'Example Ltd', years: 8, skills: ['soc', 'incident-response'], bio: 'I lead a team that watches networks day and night.', profile_url: 'https://www.example.com/test-person', ...part });
const plan = (part) => ({ title: 'A day in a SOC', minutes: 30, seats: 2, ...part });
const soon = (minutes) => new Date(Date.now() + minutes * 60000).toISOString();
async function expert(name, admin) {
  const who = await person(name);
  await call('PUT', '/experts/me', { by: who, body: profile({ full_name: name }) });
  assert.equal((await call('POST', `/experts/${who.id}/review/1`, { by: admin, body: { verified: true, proof_seen: true } })).status, 200);
  return who;
}
const listed = async (who) => (await call('GET', '/experts')).data.find((item) => item.id === who.id);

async function dial(who) {
  const socket = connect(url, { path: '/api/live', transports: ['websocket'], auth: { token: who.token }, extraHeaders: { origin: 'http://localhost:5173' }, reconnection: false, forceNew: true });
  open.push(socket);
  socket.got = [];
  socket.onAny((event, data) => socket.got.push([event, data]));
  await new Promise((done, fail) => { socket.once('connect', done); socket.once('connect_error', fail); });
  return socket;
}
const ask = (socket, event, data = {}) => socket.timeout(3000).emitWithAck(event, data);
const good = async (...args) => { const res = await ask(...args); assert.equal(res.ok, true, res.message); return res.data; };
const code = async (...args) => (await ask(...args)).code;
async function got(socket, event, match = () => true) {
  for (let i = 0; i < 100; i += 1) { const found = socket.got.findLast(([name, data]) => name === event && match(data)); if (found) return found[1]; await new Promise((ready) => { setTimeout(ready, 20); }); }
  throw new Error(`did not arrive: ${event}`);
}

test('nobody is shown as an expert before an admin has seen the proof', async () => {
  const [admin, student, who] = [await person('adm', 'admin'), await person('stu'), await person('ali')];
  const applied = await call('PUT', '/experts/me', { by: who, body: profile() });
  assert.equal(applied.data.expert.status, 'pending');
  assert.match(applied.data.expert.proof_code, /^VITV-[A-Z2-9]{8}$/);
  assert.equal(await listed(who), undefined);
  assert.equal((await call('POST', '/experts/sessions', { by: who, body: plan() })).status, 403);

  const path = `/experts/${who.id}/review/1`;
  assert.equal((await call('GET', '/experts/requests', { by: student })).status, 403);
  assert.equal((await call('POST', path, { by: who, body: { verified: true, proof_seen: true } })).status, 403, 'not by the person');
  assert.equal((await call('POST', path, { by: admin, body: { verified: true } })).status, 400, 'the proof must be seen');
  assert.equal((await call('POST', path, { by: admin, body: { verified: false } })).status, 400, 'a no needs a reason');
  assert.ok((await call('GET', '/experts/requests', { by: admin })).data.some((item) => item.id === who.id && item.proof_code === applied.data.expert.proof_code));

  // The person changes the name while the admin still looks at the old one
  await call('PUT', '/experts/me', { by: who, body: profile({ full_name: 'Somebody Famous' }) });
  assert.equal((await call('POST', path, { by: admin, body: { verified: true, proof_seen: true } })).status, 409);
  assert.equal((await call('POST', `/experts/${who.id}/review/2`, { by: admin, body: { verified: true, proof_seen: true } })).status, 200);
  const shown = await listed(who);
  assert.equal(shown.full_name, 'Somebody Famous');
  assert.equal(JSON.stringify(shown).includes('@vitv.test') || 'proof_code' in shown || 'email' in shown, false, 'nothing private');
});

test('admins cannot check themselves', async () => {
  const admin = await person('self', 'admin');
  await call('PUT', '/experts/me', { by: admin, body: profile() });
  assert.equal((await call('POST', `/experts/${admin.id}/review/1`, { by: admin, body: { verified: true, proof_seen: true } })).status, 403);
});

test('a new name or job needs a new check, a new text does not', async () => {
  const admin = await person('adm2', 'admin');
  const who = await expert('sara', admin);
  const same = profile({ full_name: 'sara' });
  assert.equal((await call('PUT', '/experts/me', { by: who, body: { ...same, skills: ['cryptography'], bio: `${same.bio} And I teach.` } })).data.expert.status, 'verified');
  const { proof_code: old } = (await call('GET', '/experts/me', { by: who })).data.expert;
  const changed = (await call('PUT', '/experts/me', { by: who, body: { ...same, headline: 'Chief of everything' } })).data.expert;
  assert.equal(changed.status, 'pending');
  assert.notEqual(changed.proof_code, old);
  assert.equal(await listed(who), undefined);
});

test('an application is checked for its shape', async () => {
  const who = await person('odd');
  for (const part of [{ profile_url: 'javascript:alert(1)' }, { profile_url: 'http://example.com' }, { profile_url: 'https://localhost/me' }, { profile_url: 'https://127.0.0.1/' }, { full_name: '<b>x</b>' }, { skills: ['hacking'] }, { skills: [] }, { bio: 'short' }, { years: 'ten' }, { status: 'verified' }]) {
    assert.equal((await call('PUT', '/experts/me', { by: who, body: profile(part) })).status, 400, JSON.stringify(part));
  }
  assert.equal((await call('PUT', '/experts/me', { by: who, body: profile({ company: '' }) })).data.expert.company, null);
});

test('seats: one each, never more than there are, and only while the session is planned', async () => {
  const admin = await person('adm3', 'admin');
  const who = await expert('omar', admin);
  const learners = await Promise.all(['l1', 'l2', 'l3', 'l4'].map((name) => person(name)));
  assert.equal((await call('POST', '/experts/sessions', { by: who, body: plan({ starts_at: soon(-60) }) })).status, 400);
  assert.equal((await call('POST', '/experts/sessions', { by: who, body: plan({ seats: 50 }) })).status, 400);
  const { data: { id } } = await call('POST', '/experts/sessions', { by: who, body: plan({ starts_at: soon(90) }) });
  const seat = `/experts/sessions/${id}/seat`;
  assert.equal((await call('PUT', seat, { by: who })).status, 400);
  const results = await Promise.all(learners.map((by) => call('PUT', seat, { by })));
  assert.deepEqual(results.map((item) => item.status).sort(), [200, 200, 409, 409]);
  const lucky = learners[results.findIndex((item) => item.status === 200)];
  assert.equal((await call('PUT', seat, { by: lucky })).status, 200, 'twice is the same seat');
  const mine = (await call('GET', '/experts/sessions', { by: lucky })).data.find((item) => item.id === id);
  assert.deepEqual([mine.taken, mine.mine], [2, true]);
  assert.equal((await call('GET', '/experts/sessions')).data.find((item) => item.id === id).mine, false);
  await call('DELETE', seat, { by: lucky });
  assert.equal((await call('PUT', seat, { by: learners[results.findIndex((item) => item.status === 409)] })).status, 200);

  assert.equal((await call('DELETE', `/experts/sessions/${id}`, { by: learners[0] })).status, 404);
  assert.equal((await call('DELETE', `/experts/sessions/${id}`, { by: who })).status, 200);
  assert.equal((await call('PUT', seat, { by: lucky })).status, 404);
  assert.equal((await call('PUT', '/experts/sessions/nonsense/seat', { by: lucky })).status, 404);
});

test('a live session: waiting, hands, questions, and only the expert decides', async () => {
  const admin = await person('adm4', 'admin');
  const who = await expert('hina', admin);
  const [a, b, c] = [await person('ana'), await person('ben'), await person('cem')];
  await pool.query('UPDATE users SET show_on_leaderboard = TRUE WHERE user_id = $1', [a.id]);
  const { data: { id: session } } = await call('POST', '/experts/sessions', { by: who, body: plan() });
  const [host, first, second, third] = await Promise.all([who, a, b, c].map(dial));

  assert.equal((await good(first, 'stage:enter', { session })).role, 'waiting');
  assert.equal((await good(host, 'stage:enter', { session })).role, 'expert');
  await got(first, 'stage:open');
  assert.equal((await good(first, 'stage:enter', { session })).role, 'learner');
  await good(second, 'stage:enter', { session });
  assert.equal(await code(third, 'stage:enter', { session }), 'full');
  assert.equal((await call('GET', '/experts/sessions')).data.find((item) => item.id === session).status, 'live');
  const { people } = await got(host, 'stage', (view) => view.people.length === 2);
  assert.deepEqual(people.map((item) => item.xp), [0, null], 'XP only for people on the leaderboard');

  // Speaking
  assert.equal(await code(host, 'stage:speak', { user: a.id, on: true }), 'hand', 'nobody is made to speak');
  await good(first, 'stage:hand', { up: true });
  assert.equal(await code(second, 'stage:speak', { user: a.id, on: true }), 'host');
  await good(host, 'stage:speak', { user: a.id, on: true });
  assert.equal((await got(second, 'stage', (view) => view.people.some((item) => item.speaks))).people.find((item) => item.speaks).id, a.id);
  await good(first, 'stage:hand', { up: false });
  await got(host, 'stage', (view) => view.people.every((item) => !item.speaks));

  // Set-up messages go between the expert and one learner only
  const candidate = { type: 'candidate', link: 'x', candidate: { candidate: 'c' } };
  await good(host, 'stage:signal', { to: a.id, data: candidate });
  assert.equal((await got(first, 'stage:signal')).from, who.id);
  assert.equal(await code(first, 'stage:signal', { to: b.id, data: candidate }), 'host');
  assert.equal(await code(third, 'stage:signal', { to: who.id, data: candidate }), 'gone');
  assert.equal(second.got.some(([event]) => event === 'stage:signal'), false);

  // Questions
  await good(first, 'stage:ask', { text: 'How do I start in a SOC?' });
  const { questions: [question] } = await got(second, 'stage', (view) => view.questions.length === 1);
  assert.deepEqual([question.votes, question.voted], [1, false]);
  await good(second, 'stage:vote', { question: question.id, on: true });
  await good(second, 'stage:vote', { question: question.id, on: true });
  await got(host, 'stage', (view) => view.questions[0]?.votes === 2);
  assert.equal(await code(second, 'stage:answered', { question: question.id, on: true }), 'host');
  await good(host, 'stage:answered', { question: question.id, on: true });

  // Taken out: the seat is free again, and the same person cannot come back
  assert.equal(await code(second, 'stage:remove', { user: a.id }), 'host');
  await good(host, 'stage:remove', { user: a.id });
  assert.equal((await got(first, 'stage:closed')).reason, 'removed');
  assert.equal(await code(first, 'stage:enter', { session }), 'removed');
  assert.equal((await good(third, 'stage:enter', { session })).view.questions.length, 0);

  // A report, with a block: gone from this and every later session of the expert
  await good(host, 'stage:report', { user: b.id, reason: 'rude', block: true });
  assert.equal(await code(second, 'stage:enter', { session }), 'gone');
  assert.ok((await call('GET', '/reports', { by: admin })).data.some((item) => item.reported === b.name && item.lab.startsWith('live: ')));

  assert.equal(await code(third, 'stage:end'), 'host');
  await good(host, 'stage:end');
  assert.equal((await got(third, 'stage:closed')).reason, 'ended');
  assert.equal(await code(host, 'stage:enter', { session }), 'gone');
  assert.equal((await listed(who)).sessions_held, 1);
});

test('a session closes when the expert is no longer verified', async () => {
  const admin = await person('adm5', 'admin');
  const who = await expert('zain', admin);
  const learner = await person('dee');
  const { data: { id: session } } = await call('POST', '/experts/sessions', { by: who, body: plan() });
  const [host, first] = [await dial(who), await dial(learner)];
  await good(host, 'stage:enter', { session });
  await good(first, 'stage:enter', { session });
  await call('POST', `/experts/${who.id}/review/1`, { by: admin, body: { verified: false, note: 'The profile page is gone.' } });
  assert.equal((await got(first, 'stage:closed')).reason, 'ended');
  assert.equal(await listed(who), undefined);
});

test('a session the expert walked away from ends when the next one starts', async () => {
  const who = await expert('nadia', await person('adm7', 'admin'));
  const sessions = [];
  for (let i = 0; i < 2; i += 1) sessions.push((await call('POST', '/experts/sessions', { by: who, body: plan() })).data.id);
  const [old, next, learner] = [await dial(who), await dial(who), await dial(await person('eve'))];
  await good(old, 'stage:enter', { session: sessions[0] });
  await good(learner, 'stage:enter', { session: sessions[0] });
  assert.equal(await code(next, 'stage:enter', { session: sessions[1] }), 'busy');
  await good(old, 'stage:leave');
  await good(next, 'stage:enter', { session: sessions[1] });
  assert.equal((await got(learner, 'stage:closed')).reason, 'ended');

  // After a crash of the server the database still says "live". Without a sign of life it disappears from the list.
  const shown = async () => (await call('GET', '/experts/sessions')).data.some((item) => item.id === sessions[1]);
  await pool.query("UPDATE expert_sessions SET live_at = NOW() - INTERVAL '7 minutes' WHERE session_id = $1", [sessions[1]]);
  assert.equal(await shown(), false);
  await live.check();
  assert.equal(await shown(), true, 'a running session gives its sign of life');
});

test('an expert cannot start hours too early', async () => {
  const who = await expert('early', await person('adm6', 'admin'));
  const { data: { id: session } } = await call('POST', '/experts/sessions', { by: who, body: plan({ starts_at: soon(120) }) });
  assert.equal(await code(await dial(who), 'stage:enter', { session }), 'early');
});

test('a session ends when the time is over or the expert stays away', () => {
  let now = 0;
  const stages = new Stages({ now: () => now });
  const stage = stages.open({ id: 's', title: 't', minutes: 30 }, { id: 'e', name: 'E' });
  stages.connected(stage, 'e', 'socket');
  stages.connected(stage, 'e', null);
  now = 4 * 60000;
  assert.equal(stages.overdue().length, 0);
  now = 6 * 60000;
  assert.equal(stages.overdue().length, 1);
  stages.connected(stage, 'e', 'again');
  assert.equal(stages.overdue().length, 0);
  now = 61 * 60000;
  assert.equal(stages.overdue().length, 1);
  stages.close(stage);
  assert.throws(() => stages.of('e'), /over/);
});

test('sample experts follow the same rules as real ones and say that they are samples', () => {
  const { EXPERTS } = require('../db/sampleExperts');
  const schemas = require('../validators/expertSchemas');
  for (const { name, headline, company, years, skills, bio, sessions } of EXPERTS) {
    assert.deepEqual(schemas.apply.safeParse({ full_name: name, headline, company, years, skills, bio, profile_url: 'https://www.example.com/' }).error?.issues, undefined, name);
    assert.match(company, /^Example /); // never a real company
    for (const [title, after, minutes, seats, taken, about] of sessions) {
      assert.deepEqual(schemas.session.safeParse({ title, about, minutes, seats, starts_at: new Date(Date.now() + after).toISOString() }).error?.issues, undefined, title);
      assert.ok(taken <= seats && taken < EXPERTS.length, title);
    }
  }
  assert.deepEqual(schemas.SKILLS.filter((skill) => !EXPERTS.some((expert) => !expert.waiting && expert.skills.includes(skill))), [], 'every field has an expert');
});
