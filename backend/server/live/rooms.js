// The team rooms: who is in them, what they did in the lab, and their chat.
// Everything is kept in memory only and is gone when the room closes. No network code here, so it can be tested alone.
const { randomBytes } = require('node:crypto');

const MINUTE = 60 * 1000;
const LIMITS = {
  members: 2,
  inviteMs: 30 * MINUTE,
  emptyMs: 10 * MINUTE, // time to come back after everybody lost the connection
  roomMs: 4 * 60 * MINUTE,
  steps: 4000,
  stepBytes: 4 * 1024,
  logBytes: 1024 * 1024,
  chat: 200,
  rooms: 500,
};

const secret = (bytes) => randomBytes(bytes).toString('base64url');

/** An error whose message may be shown to the learner. */
class RoomError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const badInvite = () => new RoomError('invite', 'This invite does not work any more. Ask your teammate for a new one.');

class Rooms {
  constructor({ now = Date.now, limits = {} } = {}) {
    this.now = now;
    this.limits = { ...LIMITS, ...limits };
    this.rooms = new Map();   // room id -> room
    this.roomOf = new Map();  // user id -> room id
    this.invites = new Map(); // invite code -> room id
  }

  create(user, lab) {
    if (this.rooms.size >= this.limits.rooms) throw new RoomError('busy', 'All team rooms are in use. Try again in a few minutes.');
    const room = {
      id: secret(16), lab, hostId: user.id, run: 1, seq: 0, steps: [], bytes: 0, seen: new Set(), chat: [],
      members: new Map(), invite: null, created: this.now(), emptySince: null,
    };
    this.rooms.set(room.id, room);
    this.#add(room, user);
    this.newInvite(room);
    return room;
  }

  #add(room, user) {
    room.members.set(user.id, { id: user.id, name: user.name, socket: null });
    this.roomOf.set(user.id, room.id);
  }

  /** Works for one person and for a short time. The old code stops working. */
  newInvite(room) {
    this.dropInvite(room);
    if (room.members.size >= this.limits.members) throw new RoomError('full', 'Your room is full.');
    room.invite = { code: secret(24), expires: this.now() + this.limits.inviteMs };
    this.invites.set(room.invite.code, room.id);
    return room.invite;
  }

  dropInvite(room) {
    if (room.invite) this.invites.delete(room.invite.code);
    room.invite = null;
  }

  byInvite(code) {
    const room = this.rooms.get(this.invites.get(code));
    if (!room || room.invite.expires <= this.now()) throw badInvite();
    return room;
  }

  /** The caller first checks that nobody in the room has blocked this person. */
  join(code, user) {
    const room = this.byInvite(code);
    if (!room.members.has(user.id)) {
      if (room.members.size >= this.limits.members) throw badInvite();
      this.#add(room, user);
      if (room.members.size >= this.limits.members) this.dropInvite(room); // full: nobody else can use the link
    }
    return room;
  }

  /** The room this person is in, or an error. Every action goes through here. */
  of(userId) {
    const room = this.rooms.get(this.roomOf.get(userId));
    if (!room) throw new RoomError('gone', 'This team room is closed.');
    return room;
  }
  asHost(userId) {
    const room = this.of(userId);
    if (room.hostId !== userId) throw new RoomError('host', 'Only the host can do that.');
    return room;
  }

  /** Remembers the connection of a member, and since when the room is empty. */
  connected(room, userId, socket) {
    const member = room.members.get(userId);
    if (member) member.socket = socket;
    room.emptySince = [...room.members.values()].some((item) => item.socket) ? null : room.emptySince ?? this.now();
  }

  /** Puts one step in the shared order. Sending the same step again, after a lost connection, changes nothing. */
  step(userId, { id, run, ch, key, body }, by = userId) {
    const room = this.of(userId);
    if (run !== room.run) throw new RoomError('old', 'The lab was started again.');
    const name = `${by}:${id}`;
    if (room.seen.has(name)) return { room, step: null };
    const bytes = Buffer.byteLength(JSON.stringify(body)) + 100;
    if (bytes > this.limits.stepBytes) throw new RoomError('large', 'That is too much at once.');
    // Moving one device makes many steps in a row. Only the last one counts, so the others are not kept.
    const last = room.steps.at(-1);
    if (key && last && last.key === key && last.ch === ch && last.by === by) {
      room.steps.pop();
      room.bytes -= last.bytes;
    }
    if (room.steps.length >= this.limits.steps || room.bytes + bytes > this.limits.logBytes) throw new RoomError('long', 'This room has a very long history. Start the lab again to continue.');
    const step = { seq: ++room.seq, id, ch, key, by, body, bytes };
    room.steps.push(step);
    room.bytes += bytes;
    room.seen.add(name);
    return { room, step };
  }

  restart(userId) {
    const room = this.of(userId);
    Object.assign(room, { run: room.run + 1, seq: 0, steps: [], bytes: 0, seen: new Set() });
    return room;
  }

  say(userId, text) {
    const room = this.of(userId);
    const message = { id: secret(6), by: userId, name: room.members.get(userId).name, text, at: this.now() };
    room.chat.push(message);
    if (room.chat.length > this.limits.chat) room.chat.shift();
    return { room, message };
  }

  /** Takes a person out. The other one becomes the host; an empty room is closed. */
  remove(room, userId) {
    room.members.delete(userId);
    this.roomOf.delete(userId);
    if (!room.members.size) return this.close(room);
    if (room.hostId === userId) { room.hostId = room.members.keys().next().value; this.dropInvite(room); }
    this.connected(room, null, null);
    return room;
  }

  close(room) {
    this.dropInvite(room);
    for (const id of room.members.keys()) this.roomOf.delete(id);
    this.rooms.delete(room.id);
    return null;
  }

  /** Closes rooms that are too old or that nobody came back to. Returns them. */
  sweep() {
    const old = [...this.rooms.values()].filter((room) =>
      this.now() - room.created > this.limits.roomMs || (room.emptySince !== null && this.now() - room.emptySince > this.limits.emptyMs));
    old.forEach((room) => this.close(room));
    return old;
  }

  /** What a member may know. `since` leaves out the steps this browser already has. */
  view(room, userId, { run, since = 0 } = {}) {
    const from = run === room.run ? since : 0;
    return {
      room: room.id, lab: room.lab, host: room.hostId, run: room.run, seq: room.seq, closes: room.created + this.limits.roomMs,
      members: this.members(room), chat: room.chat,
      steps: room.steps.filter((step) => step.seq > from).map(publicStep),
      invite: room.hostId === userId ? room.invite : null,
    };
  }
  members(room) { return [...room.members.values()].map(({ id, name, socket }) => ({ id, name, online: socket !== null })); }
}

const publicStep = ({ seq, id, ch, by, body }) => ({ seq, id, ch, by, body });

module.exports = { Rooms, RoomError, LIMITS, publicStep };
