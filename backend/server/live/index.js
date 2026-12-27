// Team rooms: two learners in the same lab, with a chat and calls.
//   Lab    every action is a "step". The server puts all steps in one order and sends them to both, so both labs stay the same.
//   Battle  Red vs Blue is played in a team room too. The server is the referee, see battles.js.
//   Chat   passes through this server and is kept in memory until the room closes.
//   Experts  one verified expert talks to a small group. See stages.js and stageActions.js.
//   Calls  go directly between the two browsers, encrypted. This server only helps them find each other ("signal").
const { Server } = require('socket.io');
const { checkToken } = require('../middleware/auth');
const userModel = require('../models/userModel');
const safetyModel = require('../models/safetyModel');
const { onSessionsEnded } = require('../services/sessionEvents');
const { Rooms, RoomError, publicStep } = require('./rooms');
const { Limiter } = require('./limits');
const { iceServers } = require('./iceServers');
const messages = require('./messages');
const { Stages } = require('./stages');
const stageActions = require('./stageActions');
const { Referee } = require('./battles');

const CONNECTIONS_PER_PERSON = 4;
const CHECK_MS = 60 * 1000;

/** Only our own website may connect. Other addresses go in LIVE_ORIGINS, separated by commas. */
function allowedOrigin(origin, env = process.env) {
  if (!origin) return false;
  const allowed = [env.WEBSITE_URL, ...(env.LIVE_ORIGINS || '').split(',')].map((item) => (item || '').trim().replace(/\/+$/, '')).filter(Boolean);
  if (allowed.includes(origin)) return true;
  if (env.NODE_ENV === 'production') return false;
  try { return /^(localhost|127\.0\.0\.1|[\w-]+\.localhost)$/.test(new URL(origin).hostname); } catch { return false; } // any port while developing
}

function attachLive(server, { rooms = new Rooms(), stages = new Stages(), limiter = new Limiter() } = {}) {
  const io = new Server(server, {
    path: '/api/live',
    transports: ['websocket'],
    serveClient: false,
    maxHttpBufferSize: 64 * 1024,
    connectTimeout: 10000,
    allowRequest: (req, done) => done(null, allowedOrigin(req.headers.origin)),
  });

  // The token comes in the first message and never in the address, where it would end up in log files.
  io.use(async (socket, next) => {
    try {
      const { token } = socket.handshake.auth ?? {};
      if (typeof token !== 'string') throw new Error('no token');
      const session = await checkToken(token);
      const user = await userModel.findById(session.id);
      if (!user) throw new Error('no account');
      const open = [...io.sockets.sockets.values()].filter((item) => item.data.user?.id === user.user_id);
      if (open.length >= CONNECTIONS_PER_PERSON) return next(new Error('too-many'));
      socket.data = { user: { id: user.user_id, name: user.username }, version: session.version, expires: session.expires };
      return next();
    } catch (err) {
      if (err.status !== 401 && !/^no /.test(err.message)) console.error('[live] sign-in check failed:', err.message);
      return next(new Error(err.status === 401 || /^no /.test(err.message) ? 'auth' : 'server'));
    }
  });

  const send = (room, event, data) => io.to(room.id).emit(event, data);
  const sendMembers = (room) => send(room, 'members', { host: room.hostId, members: rooms.members(room) });
  const socketOf = (room, userId) => io.sockets.sockets.get(room.members.get(userId)?.socket);
  const otherIn = (room, userId) => [...room.members.keys()].find((id) => id !== userId);

  /** This connection now speaks for the member. An older tab of the same person is told to stop. */
  function enter(socket, room) {
    const { id } = socket.data.user;
    const older = socketOf(room, id);
    if (older && older !== socket) { older.leave(room.id); older.emit('closed', { reason: 'other-tab' }); }
    rooms.connected(room, id, socket.id);
    socket.join(room.id);
    sendMembers(room);
    return rooms.view(room, id);
  }
  /** Puts a step in the shared list and tells both. A match that ends with it is saved. */
  function addStep(userId, data, by) {
    const { room, step } = rooms.step(userId, data, by);
    if (!step) return;
    send(room, 'step', publicStep(step));
    const finished = referee.follow(room, step);
    if (finished) referee.save(finished).then(() => send(room, 'battle:saved', {})).catch((err) => console.error('[live] saving a match failed:', err.message));
  }
  function takeOut(room, userId, reason, { counts = reason !== 'removed' } = {}) {
    const last = referee.farewell(room, userId, counts);
    if (last) addStep(userId, last.step, last.by);
    const socket = socketOf(room, userId);
    if (socket) { socket.leave(room.id); if (reason) socket.emit('closed', { reason }); }
    if (rooms.remove(room, userId)) sendMembers(room);
  }
  function closeRoom(room, reason) { send(room, 'closed', { reason }); io.in(room.id).socketsLeave(room.id); }

  async function checkBlocks(room, userId) {
    for (const member of room.members.keys()) {
      // The same words as for an old invite, so nobody learns that they were blocked
      if (member !== userId && await safetyModel.isBlocked(member, userId)) throw new RoomError('invite', 'This invite does not work any more. Ask your teammate for a new one.');
    }
  }
  const leaveOldRoom = (userId, keep) => {
    const old = rooms.rooms.get(rooms.roomOf.get(userId));
    if (old && old !== keep) takeOut(old, userId, 'left');
  };

  const stage = stageActions(io, stages);
  const referee = new Referee();

  /** [kind of allowance, what to do]. The returned value is the answer to the browser. */
  const actions = {
    ...stage.actions,
    'room:create': ['room', (socket, { lab }) => {
      leaveOldRoom(socket.data.user.id);
      return enter(socket, rooms.create(socket.data.user, lab));
    }],
    'room:peek': ['room', async (socket, { invite }) => {
      const room = rooms.byInvite(invite);
      await checkBlocks(room, socket.data.user.id);
      return { lab: room.lab, host: room.members.get(room.hostId).name, own: room.members.has(socket.data.user.id) };
    }],
    'room:join': ['room', async (socket, { invite }) => {
      const { user } = socket.data;
      await checkBlocks(rooms.byInvite(invite), user.id);
      const room = rooms.byInvite(invite); // again: it may have filled up in the meantime
      leaveOldRoom(user.id, room);
      return enter(socket, rooms.join(invite, user));
    }],
    'room:resume': ['room', (socket, { room: id, run, since }) => {
      const { user } = socket.data;
      const room = rooms.of(user.id);
      if (room.id !== id) throw new RoomError('gone', 'This team room is closed.');
      enter(socket, room);
      return rooms.view(room, user.id, { run, since });
    }],
    'room:invite': ['room', (socket) => rooms.newInvite(rooms.asHost(socket.data.user.id))],
    'room:remove': ['room', (socket, { user }) => {
      const room = rooms.asHost(socket.data.user.id);
      if (user === socket.data.user.id || !room.members.has(user)) throw new RoomError('gone', 'That person is not in the room.');
      takeOut(room, user, 'removed');
      return {};
    }],
    'room:leave': ['room', (socket) => { takeOut(rooms.of(socket.data.user.id), socket.data.user.id); return {}; }],
    'room:restart': ['room', (socket) => {
      const room = rooms.restart(socket.data.user.id);
      send(room, 'restarted', { run: room.run, by: socket.data.user.id });
      return {};
    }],
    step: ['step', (socket, data) => {
      const { id } = socket.data.user;
      referee.check(rooms.of(id), id, data);
      addStep(id, data);
      return {};
    }],
    chat: ['chat', (socket, { text }) => {
      const { room, message } = rooms.say(socket.data.user.id, text);
      send(room, 'chat', message);
      return {};
    }],
    at: ['at', (socket, data) => { socket.to(rooms.of(socket.data.user.id).id).emit('at', { user: socket.data.user.id, ...data }); return {}; }],
    signal: ['signal', (socket, { data }) => {
      const room = rooms.of(socket.data.user.id);
      const other = socketOf(room, otherIn(room, socket.data.user.id));
      if (!other) throw new RoomError('away', 'Your teammate is not connected right now.');
      other.emit('signal', { from: socket.data.user.id, data });
      return {};
    }],
    ice: ['ice', (socket) => { rooms.of(socket.data.user.id); return iceServers(socket.data.user.id); }],
    report: ['report', async (socket, { user, reason, block }) => {
      const me = socket.data.user.id;
      const room = rooms.of(me);
      // Also someone who has just left, as long as they wrote something here
      const known = room.members.has(user) || room.chat.some((message) => message.by === user);
      if (user === me || !known) throw new RoomError('gone', 'That person is not in the room.');
      await safetyModel.report({ reporter: me, reported: user, lab: room.lab, reason, chat: room.chat.slice(-30).map(({ name, text, at }) => ({ name, text, at })) });
      if (block) {
        await safetyModel.block(me, user);
        if (room.members.has(user) && room.members.has(me)) takeOut(room, room.hostId === me ? user : me, room.hostId === me ? 'removed' : 'left', { counts: false });
      }
      return {};
    }],
  };

  io.on('connection', (socket) => {
    const { user } = socket.data;
    if (socket.data.expires) {
      const timer = setTimeout(() => socket.disconnect(true), Math.min(socket.data.expires - Date.now(), 2 ** 31 - 1));
      timer.unref();
      socket.on('disconnect', () => clearTimeout(timer));
    }
    // Far more messages than the website ever sends: hang up
    socket.use((_packet, next) => (limiter.take(user.id, 'all') ? next() : socket.disconnect(true)));

    for (const [event, [kind, run]] of Object.entries(actions)) {
      socket.on(event, async (payload, answer) => {
        const reply = typeof answer === 'function' ? answer : () => {};
        try {
          // Its own code, so the website waits a moment and sends the same step again
          if (!limiter.take(user.id, kind)) throw new RoomError('slow', 'That was a bit fast. Wait a moment and try again.');
          const result = messages[event].safeParse(payload);
          if (!result.success) throw new RoomError('bad', result.error.issues[0].message);
          reply({ ok: true, data: await run(socket, result.data) });
        } catch (err) {
          if (!(err instanceof RoomError)) console.error(`[live] ${event} failed:`, err.message);
          reply({ ok: false, code: err instanceof RoomError ? err.code : 'server', message: err instanceof RoomError ? err.message : 'Something went wrong. Please try again.' });
        }
      });
    }

    socket.on('disconnect', () => {
      stage.disconnected(socket);
      const room = rooms.rooms.get(rooms.roomOf.get(user.id));
      if (room?.members.get(user.id)?.socket !== socket.id) return; // an older tab
      rooms.connected(room, user.id, null);
      sendMembers(room);
    });
  });

  const hangUp = (userId) => { for (const socket of io.sockets.sockets.values()) if (socket.data.user?.id === userId) socket.disconnect(true); };
  const stopListening = onSessionsEnded(hangUp);

  /** Once a minute: close old rooms, and hang up on sessions that ended on another copy of the server. */
  async function check() {
    rooms.sweep().forEach((room) => closeRoom(room, 'time'));
    await stage.sweep();
    limiter.sweep();
    const sockets = [...io.sockets.sockets.values()].filter((socket) => socket.data.user);
    if (!sockets.length) return;
    const versions = await userModel.getTokenVersions([...new Set(sockets.map((socket) => socket.data.user.id))]);
    for (const socket of sockets) if (versions.get(socket.data.user.id) !== socket.data.version) socket.disconnect(true);
  }
  const timer = setInterval(() => check().catch((err) => console.error('[live] check failed:', err.message)), CHECK_MS);
  timer.unref();

  return { io, rooms, stages, check, close() { clearInterval(timer); stopListening(); stage.close(); return io.close(); } };
}

module.exports = { attachLive, allowedOrigin };
