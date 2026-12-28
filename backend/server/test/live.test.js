// Team rooms. Run with:  npm test   (needs DATABASE_URL and npm run db:init first)
// Makes its own accounts and deletes them again; it never touches other data.
require('dotenv').config({ quiet: true });
process.env.JWT_SECRET ||= 'only-for-tests';
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { io: connect } = require('socket.io-client');
const app = require('../app');
const pool = require('../config/db');
const userModel = require('../models/userModel');
const { signToken } = require('../utils/token');
const { sessionsEnded } = require('../services/sessionEvents');
const { attachLive, allowedOrigin } = require('../live');
const { Rooms } = require('../live/rooms');
const { Limiter } = require('../live/limits');
const { iceServers } = require('../live/iceServers');

const run = randomBytes(4).toString('hex');
const ORIGIN = 'http://localhost:5173';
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
/** Resolves to the open connection, or to the reason it was refused. */
function dial(token, origin = ORIGIN) {
  const socket = connect(url, { path: '/api/live', transports: ['websocket'], auth: { token }, extraHeaders: { origin }, reconnection: false, forceNew: true });
  open.push(socket);
  socket.got = [];
  socket.onAny((event, data) => socket.got.push([event, data]));
  return new Promise((done) => { socket.once('connect', () => done(socket)); socket.once('connect_error', (err) => done(err.message)); });
}
const ask = (socket, event, data = {}) => socket.timeout(3000).emitWithAck(event, data);
const good = async (...args) => { const res = await ask(...args); assert.equal(res.ok, true, res.message); return res.data; };
const code = async (...args) => (await ask(...args)).code;
async function until(check, what) {
  for (let i = 0; i < 100; i += 1) { const found = check(); if (found) return found; await new Promise((ready) => { setTimeout(ready, 20); }); }
  throw new Error(`did not happen: ${what}`);
}
const got = (socket, event, match = () => true) => until(() => socket.got.find(([name, data]) => name === event && match(data)), event).then(([, data]) => data);
const step = (id, line, runNumber = 1) => ({ id, run: runNumber, ch: 'shell', body: { line } });
async function pair(a, b, lab = 'linux-fundamentals') {
  const [first, second] = [await dial(a.token), await dial(b.token)];
  const room = await good(first, 'room:create', { lab });
  await good(second, 'room:join', { invite: room.invite.code });
  return [first, second, room];
}

test('only our website and signed-in people can connect', async () => {
  const a = await person('door');
  assert.equal(typeof await dial(a.token), 'object');
  assert.equal(await dial('nonsense'), 'auth');
  assert.equal(await dial(undefined), 'auth');
  assert.equal(await dial(a.token, 'https://evil.example'), 'websocket error');
  assert.equal(allowedOrigin('http://localhost:5174', { NODE_ENV: 'production', WEBSITE_URL: 'https://vitv.example' }), false);
  assert.equal(allowedOrigin('https://vitv.example', { NODE_ENV: 'production', WEBSITE_URL: 'https://vitv.example/' }), true);
  assert.equal(allowedOrigin('https://vitv.example.evil.example', { WEBSITE_URL: 'https://vitv.example' }), false);
  assert.equal(allowedOrigin('http://localhost.evil.example', {}), false);
  assert.equal(allowedOrigin(undefined, {}), false);
});

test('two people share one order of steps, and a third cannot get in', async () => {
  const [a, b, c] = [await person('ana'), await person('ben'), await person('cat')];
  const [first, second] = [await dial(a.token), await dial(b.token)];
  const room = await good(first, 'room:create', { lab: 'linux-fundamentals' });
  const invite = room.invite.code;
  await good(first, 'step', step('1', 'pwd'));
  assert.deepEqual(await good(second, 'room:peek', { invite }), { lab: 'linux-fundamentals', host: a.name, own: false });
  const joined = await good(second, 'room:join', { invite });
  assert.deepEqual(joined.steps.map((item) => item.body.line), ['pwd']);
  assert.equal(joined.invite, null, 'only the host sees the invite');

  const third = await dial(c.token);
  assert.equal(await code(third, 'room:join', { invite }), 'invite');
  assert.equal(await code(third, 'step', step('1', 'whoami')), 'gone');
  assert.equal(await code(third, 'room:resume', { room: room.room }), 'gone');

  await Promise.all(Array.from({ length: 20 }, (_, i) => ask(i % 2 ? first : second, 'step', step(`x${i}`, `echo ${i}`))));
  const order = (socket) => socket.got.filter(([event, data]) => event === 'step' && data.seq > 1).map(([, data]) => `${data.seq}:${data.body.line}`);
  await until(() => order(first).length === 20 && order(second).length === 20, 'all steps');
  assert.deepEqual(order(first), order(second));
  assert.ok(!third.got.length, 'nothing leaks to somebody outside');
});

test('after a lost connection nothing is missing and nothing is done twice', async () => {
  const [a, b] = [await person('lost'), await person('stay')];
  const [first, second, room] = await pair(a, b);
  await good(first, 'step', step('1', 'pwd'));
  first.disconnect();
  await got(second, 'members', (data) => data.members.some((item) => !item.online));
  await good(second, 'step', step('1', 'ls')); // the same id as the other person's: still a new step
  const again = await dial(a.token);
  const view = await good(again, 'room:resume', { room: room.room, run: 1, since: 1 });
  assert.deepEqual(view.steps.map((item) => item.body.line), ['ls']);
  await good(again, 'step', step('1', 'pwd')); // the browser was not sure it had arrived
  assert.equal((await good(again, 'room:resume', { room: room.room })).steps.length, 2);
});

test('starting again clears the steps, and late steps of the old run are refused', async () => {
  const [first, second] = await pair(await person('again'), await person('mate'));
  await good(first, 'step', step('1', 'pwd'));
  await good(second, 'room:restart');
  assert.equal((await got(first, 'restarted')).run, 2);
  assert.equal(await code(first, 'step', step('2', 'ls')), 'old');
  await good(first, 'step', step('3', 'ls', 2));
});

test('chat reaches both, has limits, and is gone with the room', async () => {
  const [a, b] = [await person('chat'), await person('talk')];
  const [first, second, room] = await pair(a, b);
  await good(first, 'chat', { text: '  <b>hi</b>  ' });
  const message = await got(second, 'chat');
  assert.equal(message.text, '<b>hi</b>'); // sent as text; the website never turns it into HTML
  assert.equal(message.by, a.id);
  assert.equal(await code(first, 'chat', { text: '   ' }), 'bad');
  assert.equal(await code(first, 'chat', { text: 'x'.repeat(1001) }), 'bad');
  const codes = await Promise.all(Array.from({ length: 15 }, () => code(first, 'chat', { text: 'spam' })));
  assert.ok(codes.includes('slow'));
  await good(first, 'room:leave');
  await good(second, 'room:leave');
  assert.equal(live.rooms.rooms.has(room.room), false);
});

test('the host can take somebody out; a guest cannot', async () => {
  const [a, b] = [await person('host'), await person('guest')];
  const [first, second, room] = await pair(a, b);
  assert.equal(await code(second, 'room:remove', { user: a.id }), 'host');
  assert.equal(await code(second, 'room:invite'), 'host');
  assert.equal(await code(first, 'room:invite'), 'full');
  await good(first, 'room:remove', { user: b.id });
  assert.equal((await got(second, 'closed')).reason, 'removed');
  assert.equal(await code(second, 'chat', { text: 'still here?' }), 'gone');
  assert.equal(await code(second, 'room:join', { invite: room.invite.code }), 'invite');
  const fresh = await good(first, 'room:invite');
  await good(second, 'room:join', { invite: fresh.code });
  await good(first, 'room:leave');
  assert.equal((await got(second, 'members', (data) => data.members.length === 1)).host, b.id);
});

test('call messages only go to the teammate and must have the right shape', async () => {
  const [a, b] = [await person('call'), await person('pick')];
  const [first, second] = await pair(a, b);
  await good(first, 'signal', { data: { type: 'ring', call: 'c1' } });
  assert.deepEqual(await got(second, 'signal'), { from: a.id, data: { type: 'ring', call: 'c1' } });
  assert.ok(!first.got.some(([event]) => event === 'signal'));
  assert.equal(await code(first, 'signal', { data: { type: 'offer', call: 'c1' } }), 'bad');
  assert.equal(await code(first, 'signal', { data: { type: 'ring', call: 'c1', extra: 1 } }), 'bad');
  assert.deepEqual(await good(first, 'ice'), await iceServers(a.id));
  second.disconnect();
  await got(first, 'members', (data) => data.members.some((item) => !item.online));
  assert.equal(await code(first, 'signal', { data: { type: 'ring', call: 'c2' } }), 'away');
});

test('a report keeps the chat for the admin, and a blocked person cannot come back', async () => {
  const [a, b, boss] = [await person('safe'), await person('rude'), await person('boss', 'admin')];
  const [first, second] = await pair(a, b);
  await good(second, 'chat', { text: 'something rude' });
  assert.equal(await code(first, 'report', { user: boss.id, reason: 'rude', block: true }), 'gone');
  await good(first, 'report', { user: b.id, reason: 'rude', block: true });
  assert.equal((await got(second, 'closed')).reason, 'removed');
  const invite = (await good(first, 'room:invite')).code;
  assert.equal(await code(second, 'room:peek', { invite }), 'invite');
  assert.equal(await code(second, 'room:join', { invite }), 'invite');

  const get = async (path, token, method = 'GET') => { const res = await fetch(`${url}/api${path}`, { method, headers: { Authorization: `Bearer ${token}` } }); return { status: res.status, ...(await res.json()) }; };
  assert.equal((await get('/reports', a.token)).status, 403);
  const found = (await get('/reports', boss.token)).data.find((row) => row.reported === b.name);
  assert.equal(found.chat[0].text, 'something rude');
  assert.deepEqual((await get('/blocks', a.token)).data.map((row) => row.username), [b.name]);
  assert.equal((await get(`/blocks/${a.id}`, b.token, 'DELETE')).status, 404); // the blocked person cannot undo it
  assert.equal((await get(`/blocks/${b.id}`, a.token, 'DELETE')).status, 200);
  await good(second, 'room:join', { invite });
});

test('ending a session hangs up its connections', async () => {
  const [a, b] = [await person('ended'), await person('version')];
  const [first, second] = [await dial(a.token), await dial(b.token)];
  sessionsEnded(a.id);
  await until(() => first.disconnected, 'hang up at once');
  await pool.query('UPDATE users SET token_version = token_version + 1 WHERE user_id = $1', [b.id]); // as if on another copy
  await live.check();
  await until(() => second.disconnected, 'hang up at the check');
  assert.equal(await dial(b.token), 'auth');
});

test('wrong and huge messages are refused', async () => {
  const [first] = await pair(await person('wrong'), await person('huge'));
  assert.equal(await code(first, 'room:create', { lab: 'constructor' }), 'bad');
  assert.equal(await code(first, 'step', { ...step('1', 'x'), ch: 'other' }), 'bad');
  assert.equal(await code(first, 'step', step('1', 'x'.repeat(5000))), 'large');
  assert.equal(await code(first, 'step', null), 'bad');
  first.emit('chat', { text: 'x'.repeat(70000) });
  await until(() => first.disconnected, 'hang up on a huge message');
});

test('rooms: time limits, one invite at a time, and moves are not all kept', () => {
  let now = 0;
  const rooms = new Rooms({ now: () => now, limits: { steps: 5 } });
  const [ana, ben] = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Ben' }];
  const room = rooms.create(ana, 'lan-builder');
  rooms.connected(room, 'a', 's1');
  const old = room.invite.code;
  assert.notEqual(rooms.newInvite(room).code, old);
  assert.throws(() => rooms.join(old, ben), { code: 'invite' });
  now += 31 * 60000;
  assert.throws(() => rooms.join(room.invite.code, ben), { code: 'invite' });

  for (let i = 0; i < 50; i += 1) rooms.step('a', { id: `m${i}`, run: 1, ch: 'lan', key: 'move:x', body: { x: i } });
  assert.deepEqual(rooms.view(room, 'a').steps.map((item) => [item.seq, item.body.x]), [[50, 49]]);
  for (let i = 0; i < 4; i += 1) rooms.step('a', { id: `s${i}`, run: 1, ch: 'lan', body: {} });
  assert.throws(() => rooms.step('a', { id: 'more', run: 1, ch: 'lan', body: {} }), { code: 'long' });

  rooms.connected(room, 'a', null);
  now += 11 * 60000;
  assert.deepEqual(rooms.sweep(), [room]);
  assert.throws(() => rooms.of('a'), { code: 'gone' });
  assert.equal(rooms.invites.size + rooms.roomOf.size, 0);
});

test('the allowance fills up again with time', () => {
  let now = 0;
  const limiter = new Limiter(() => now);
  const takes = Array.from({ length: 4 }, () => limiter.take('a', 'report'));
  assert.deepEqual(takes, [true, true, true, false]);
  assert.equal(limiter.take('b', 'report'), true);
  now += 30000;
  assert.equal(limiter.take('a', 'report'), true);
});

test('relay logins end by themselves and the secret stays on the server', async () => {
  assert.deepEqual(await iceServers('me', { STUN_URLS: 'none' }), { iceServers: [], relayOnly: false });
  assert.equal((await iceServers('me', {})).iceServers[0].urls[0], 'stun:stun.l.google.com:19302'); // public STUN by default
  const own = await iceServers('me', { STUN_URLS: 'none', TURN_URLS: 'turns:t.example:5349', TURN_SECRET: 'top secret' }, 1000000);
  assert.equal(own.relayOnly, true);
  assert.equal(own.iceServers[0].username, '15400:me');
  assert.ok(!JSON.stringify(own).includes('top secret'));

  const real = globalThis.fetch;
  globalThis.fetch = async (address, options) => {
    assert.match(address, /\/keys\/key\/credentials\/generate-ice-servers$/);
    assert.equal(options.headers.Authorization, 'Bearer token');
    return Response.json({ iceServers: [{ urls: ['stun:s:3478', 'stun:s:53'] }, { urls: ['turn:t:3478?transport=udp', 'turn:t:53?transport=udp'], username: 'u', credential: 'c' }] }, { status: 201 });
  };
  try {
    const cloud = await iceServers('me', { STUN_URLS: 'none', CLOUDFLARE_TURN_KEY_ID: 'key', CLOUDFLARE_TURN_TOKEN: 'token' });
    assert.deepEqual(cloud.iceServers.flatMap((item) => item.urls), ['stun:s:3478', 'turn:t:3478?transport=udp']);
  } finally { globalThis.fetch = real; }
});

/* ---------- Red vs Blue ---------- */
const { nextDuel, noDuel, sealed } = require('../services/battle/duel');
const hash = (text) => createHash('sha256').update(text).digest('hex');
const send = (socket, body, runNo = 1) => ask(socket, 'step', { id: randomBytes(6).toString('hex'), run: runNo, ch: 'battle', body });
const battleApi = (token, options = {}) => fetch(`${url}/api/battles`, { ...options, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` } }).then(async (res) => ({ status: res.status, ...(await res.json()) }));

/** Two people in a battle room. `red` and `blue` are their connections. */
async function arena(names) {
  const [a, b] = await Promise.all(names.map((name) => person(name)));
  const [red, blue] = await Promise.all([dial(a.token), dial(b.token)]);
  const room = await good(red, 'room:create', { lab: 'red-vs-blue' });
  await good(blue, 'room:join', { invite: room.invite.code });
  return { a, b, red, blue };
}
/** One round: both lock, then both open. */
async function round({ red, blue }, game, no, redMove, blueMove, { salt = 'x' } = {}) {
  await Promise.all([send(red, { type: 'lock', game, round: no, hash: hash(sealed(game, no, redMove, 'r')) }), send(blue, { type: 'lock', game, round: no, hash: hash(sealed(game, no, blueMove, 'x')) })]);
  await Promise.all([send(red, { type: 'open', game, round: no, move: redMove, salt: 'r' }), send(blue, { type: 'open', game, round: no, move: blueMove, salt })]);
}

test('battle: the server follows the match and saves who has won', async () => {
  const at = await arena(['red', 'blue']);
  assert.equal((await send(at.red, { type: 'start', side: 'red', other: randomUUID(), game: 1 })).code, 'away', 'nobody can be drawn into a match');
  assert.equal((await ask(at.red, 'step', { id: 'x', run: 1, ch: 'shell', body: {} })).code, 'bad', 'no lab steps in a battle room');
  await send(at.red, { type: 'start', side: 'red', other: at.b.id, game: 1 });
  // Red takes the website and the database, and Blue sleeps.
  const plan = [{ type: 'exploit', at: 'web' }, { type: 'exploit', at: 'db' }, { type: 'wait' }, { type: 'wait' }, { type: 'wait' }];
  for (const [i, move] of plan.entries()) await round(at, 1, i + 1, move, { type: 'wait' });
  await got(at.blue, 'battle:saved');
  // Both browsers and the server see the same: 1 + 4 + 4 + 4 + 4 GB, and 15 are enough.
  const seen = at.blue.got.filter(([name]) => name === 'step').reduce((duel, [, step]) => nextDuel(duel, step.by, step.body, hash), noDuel());
  assert.deepEqual([seen.battle.winner, seen.battle.stolen, seen.rounds.length], ['red', 15, 5]);
  const [mine, theirs] = await Promise.all([battleApi(at.a.token), battleApi(at.b.token)]);
  assert.deepEqual([mine.data.played, mine.data.won, theirs.data.played, theirs.data.won], [1, 1, 1, 0]);
  assert.deepEqual([mine.data.matches[0].side, mine.data.matches[0].opponent, mine.data.matches[0].moves.length], ['red', at.b.name, 5]);
});

test('battle: a changed move counts as waiting, and leaving counts as giving up', async () => {
  const at = await arena(['fair', 'cheat']);
  await send(at.red, { type: 'start', side: 'red', other: at.b.id, game: 1 });
  await round(at, 1, 1, { type: 'exploit', at: 'web' }, { type: 'watch', at: 'web' }, { salt: 'not the secret number of the lock' });
  await good(at.blue, 'room:leave');
  await got(at.red, 'battle:saved');
  const { data } = await battleApi(at.a.token);
  assert.deepEqual([data.won, data.matches[0].reason, data.matches[0].moves], [1, 'gave-up', [[{ type: 'exploit', at: 'web' }, { type: 'wait' }]]]);
});

test('battle: when somebody is taken out nobody wins, and a new match can start', async () => {
  const at = await arena(['keeper', 'visitor']);
  await send(at.red, { type: 'start', side: 'blue', other: at.b.id, game: 1 });
  await round({ red: at.blue, blue: at.red }, 1, 1, { type: 'phish' }, { type: 'warn' });
  await good(at.red, 'room:remove', { user: at.b.id });
  await got(at.red, 'step', (step) => step.by === 'server' && step.body.type === 'stop');
  assert.equal((await battleApi(at.a.token)).data.played, 0);
  const c = await person('third');
  const third = await dial(c.token);
  await good(third, 'room:join', { invite: (await good(at.red, 'room:invite')).code });
  assert.equal((await send(third, { type: 'start', side: 'red', other: at.a.id, game: 2 })).ok, true);
});

test('battle: a match against the computer is played again before it is saved', async () => {
  const me = await person('solo');
  const post = (body) => battleApi(me.token, { method: 'POST', body: JSON.stringify(body) });
  const wait = { type: 'wait' };
  const match = { id: randomUUID(), side: 'blue', level: 'easy', gave_up: false, moves: Array.from({ length: 10 }, () => [wait, wait]) };
  assert.equal((await post(match)).data.winner, 'blue', 'time is over');
  await post(match); // the same one again, after a lost answer
  assert.equal((await post({ ...match, id: randomUUID(), moves: match.moves.slice(1) })).status, 400, 'not finished');
  assert.equal((await post({ ...match, id: randomUUID(), side: 'red', moves: [[{ type: 'exploit', at: 'db' }, wait], ...match.moves.slice(1)] })).status, 400, 'nobody can start at the database');
  assert.equal((await post({ ...match, id: randomUUID(), side: 'red', moves: match.moves.slice(0, 3), gave_up: true })).data.winner, 'blue');
  const { data } = await battleApi(me.token);
  assert.deepEqual([data.played, data.won, data.matches[0].opponent, data.matches[0].level], [2, 1, null, 'easy']);
  assert.equal((await battleApi('nonsense')).status, 401);
});
