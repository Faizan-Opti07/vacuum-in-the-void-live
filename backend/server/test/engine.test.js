// The Engine Room. Run with:  npm test   (needs DATABASE_URL and npm run db:init first)
// Makes its own account and deletes it again; it never touches other data.
require('dotenv').config({ quiet: true });
process.env.JWT_SECRET ||= 'only-for-tests';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const jwt = require('jsonwebtoken');
const app = require('../app');
const pool = require('../config/db');
const bloom = require('../services/bloomFilter');
const userModel = require('../models/userModel');
const { signToken } = require('../utils/token');

const name = `engine_${randomBytes(4).toString('hex')}`;
let server, base, user;

before(async () => {
  server = app.listen(0);
  await new Promise((ready) => { server.once('listening', ready); });
  base = `http://127.0.0.1:${server.address().port}/api`;
  user = await userModel.createWithStarterGrant({ username: name, email: `${name}@vitv.test`, passwordHash: 'x' });
  await bloom.addUser(name, `${name}@vitv.test`);
});
after(async () => {
  await pool.query('DELETE FROM users WHERE user_id = $1', [user.user_id]);
  server.close();
  await pool.end();
});

/** `from` is the address of the visitor, because the limit counts per address. */
async function call(path, { token, from = '203.0.113.1', method = 'GET' } = {}) {
  const res = await fetch(base + path, { method, headers: { 'X-Forwarded-For': from, ...(token && { Authorization: `Bearer ${token}` }) } });
  return { status: res.status, ...(await res.json()) };
}
const demo = async () => (await call('/engine/token')).data.token;
const trip = (who, token, from) => call(`/engine/trip?name=${encodeURIComponent(who)}`, { token, from });
const parts = (res) => res.data.steps.map((step) => step.part);

test('a new name never reaches the database, a known one is asked once and then remembered', async () => {
  const token = await demo();
  const fresh = await trip(`${name}_other`, token);
  assert.equal(fresh.status, 200);
  assert.deepEqual(parts(fresh), ['limiter', 'token', 'bloom']);
  assert.equal(fresh.data.taken, false);
  const { positions, bits, maybe } = fresh.data.steps[2];
  assert.equal(positions.length, bloom.filter.k);
  assert.ok(!maybe && bits.includes(0));

  const known = await trip(name, token);
  assert.deepEqual(parts(known), ['limiter', 'token', 'bloom', 'cache', 'database']);
  assert.ok(known.data.taken && !known.data.steps[3].hit && !known.data.steps[2].bits.includes(0));
  const again = await trip(name, token);
  assert.deepEqual(parts(again), ['limiter', 'token', 'bloom', 'cache']);
  assert.ok(again.data.taken && again.data.steps[3].hit);
  assert.ok(again.data.steps.every((step) => step.us >= 0) && again.data.total_us > 0);

  assert.deepEqual(parts(await call(`/engine/trip?forget=1&name=${name}`, { token })), ['limiter', 'token', 'bloom', 'cache', 'database']);
  assert.equal((await trip('', token)).status, 400);
  assert.equal((await trip('x'.repeat(41), token)).status, 400);
});

test('a changed token is stopped, and tokens of the Engine Room open nothing else', async () => {
  const token = await demo();
  const [head, body, signature] = token.split('.');
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const admin = part({ ...JSON.parse(Buffer.from(body, 'base64url')), role: 'admin' });
  const reason = async (value) => { const res = await trip('someone', value, '203.0.113.2'); assert.equal(res.status, 401); assert.deepEqual(parts(res), ['limiter', 'token']); return res.data.steps[1].reason; };
  assert.equal(await reason(`${head}.${admin}.${signature}`), 'changed');
  assert.equal(await reason(`${part({ alg: 'none', typ: 'JWT' })}.${admin}.`), 'unsigned');
  assert.equal(await reason(undefined), 'missing');
  assert.equal(await reason('nonsense'), 'broken');
  assert.equal(await reason(signToken(user)), 'changed', 'a real session is not accepted here');
  assert.equal((await call('/auth/me', { token })).status, 401, 'and this token opens no account');
  assert.equal(jwt.decode(token).role, 'student');
});

test('the 31st request in 15 seconds is stopped before any work is done', async () => {
  const token = await demo();
  const from = '203.0.113.3';
  for (let i = 0; i < 30; i += 1) assert.equal((await trip('someone', token, from)).status, 200);
  const stopped = await trip('someone', token, from);
  assert.equal(stopped.status, 429);
  assert.deepEqual(parts(stopped), ['limiter']);
  assert.equal(stopped.data.steps[0].left, 0);
  assert.ok(stopped.data.steps[0].reset_ms > 0);
  assert.equal((await trip('someone', token, '203.0.113.4')).status, 200, 'other visitors are not affected');
});

test('switching off a copy needs an account and several copies', async () => {
  const status = await call('/engine/status');
  assert.equal(status.data.copies.length, 1);
  assert.equal(status.data.can_stop, false);
  assert.equal(status.data.bloom.bits, bloom.filter.m);
  assert.equal((await call('/engine/stop-copy', { method: 'POST' })).status, 401);
  assert.equal((await call('/engine/stop-copy', { method: 'POST', token: signToken(user) })).status, 409);
});
