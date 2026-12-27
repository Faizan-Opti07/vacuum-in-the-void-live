// The live sessions of Constellation: one verified expert and a small group of learners.
// Who is there, who may speak, and the questions. In memory only; no network code here, so it can be tested alone.
//
// Sound and picture go directly from the expert's browser to each learner. When the expert lets a learner speak, that
// voice goes to the expert's browser, which passes it on to the others. So nobody is heard without the expert's yes.
const { randomBytes } = require('node:crypto');
const { RoomError } = require('./rooms');

const MINUTE = 60 * 1000;
const LIMITS = {
  extraMs: 30 * MINUTE,    // a session may run over its time by this much
  hostAwayMs: 5 * MINUTE,  // time to come back after a lost connection
  questions: 100,
  perPerson: 5,            // open questions
};
const gone = () => new RoomError('gone', 'This session is over.');

class Stages {
  constructor({ now = Date.now, limits = {} } = {}) {
    this.now = now;
    this.limits = { ...LIMITS, ...limits };
    this.stages = new Map();  // session id -> stage
    this.stageOf = new Map(); // user id -> session id
  }

  open(session, host) {
    const stage = this.stages.get(session.id) ?? {
      id: session.id, title: session.title, host: { ...host, socket: null, media: { mic: true, camera: false, screen: false } }, started: this.now(),
      ends: this.now() + session.minutes * MINUTE, away: null, people: new Map(), questions: [], removed: new Set(),
    };
    this.stages.set(stage.id, stage);
    this.stageOf.set(host.id, stage.id);
    return stage;
  }

  /** `xp` is only given for learners who chose to be on the leaderboard. */
  join(stage, user, xp) {
    if (stage.removed.has(user.id)) throw new RoomError('removed', 'The expert took you out of this session.');
    // `visit` changes when the same person comes back, so the expert's browser knows to connect again
    stage.people.set(user.id, { id: user.id, visit: randomBytes(6).toString('base64url'), name: user.name, xp, socket: null, hand: null, speaks: false });
    this.stageOf.set(user.id, stage.id);
    return stage;
  }

  of(userId) {
    const stage = this.stages.get(this.stageOf.get(userId));
    if (!stage) throw gone();
    return stage;
  }
  asHost(userId) {
    const stage = this.of(userId);
    if (stage.host.id !== userId) throw new RoomError('host', 'Only the expert can do that.');
    return stage;
  }
  learner(stage, userId) {
    const person = stage.people.get(userId);
    if (!person) throw new RoomError('left', 'That person is not here any more.');
    return person;
  }
  member(stage, userId) { return stage.host.id === userId ? stage.host : stage.people.get(userId); }

  connected(stage, userId, socket) {
    if (stage.host.id === userId) { stage.host.socket = socket; stage.away = socket ? null : this.now(); } else if (stage.people.has(userId)) stage.people.get(userId).socket = socket;
  }

  media(hostId, media) {
    const stage = this.asHost(hostId);
    stage.host.media = media;
    return stage;
  }

  hand(userId, up) {
    const stage = this.of(userId);
    const person = this.learner(stage, userId);
    person.hand = up ? person.hand ?? this.now() : null;
    if (!up) person.speaks = false; // also how a learner gives the word back
    return stage;
  }
  speak(hostId, userId, on) {
    const stage = this.asHost(hostId);
    const person = this.learner(stage, userId);
    if (on && person.hand === null) throw new RoomError('hand', 'That person has put the hand down.');
    person.speaks = on;
    if (!on) person.hand = null;
    return stage;
  }

  ask(userId, text) {
    const stage = this.of(userId);
    const { name } = this.learner(stage, userId);
    if (stage.questions.length >= this.limits.questions) throw new RoomError('many', 'There are no more places for questions in this session.');
    if (stage.questions.filter((item) => item.by === userId && !item.answered).length >= this.limits.perPerson) throw new RoomError('many', 'Wait until one of your questions is answered.');
    stage.questions.push({ id: randomBytes(6).toString('base64url'), by: userId, name, text, at: this.now(), answered: false, votes: new Set([userId]) });
    return stage;
  }
  #question(stage, id) {
    const question = stage.questions.find((item) => item.id === id);
    if (!question) throw new RoomError('left', 'That question is not here any more.');
    return question;
  }
  vote(userId, id, on) {
    const stage = this.of(userId);
    this.learner(stage, userId);
    const { votes } = this.#question(stage, id);
    if (on) votes.add(userId); else votes.delete(userId);
    return stage;
  }
  answered(hostId, id, on) {
    const stage = this.asHost(hostId);
    this.#question(stage, id).answered = on;
    return stage;
  }

  /** A learner goes. After `forGood` the same person cannot come back, and the open questions are taken away. */
  leave(stage, userId, forGood = false) {
    stage.people.delete(userId);
    if (this.stageOf.get(userId) === stage.id) this.stageOf.delete(userId);
    if (forGood) { stage.removed.add(userId); stage.questions = stage.questions.filter((item) => item.by !== userId); }
  }

  close(stage) {
    for (const id of [stage.host.id, ...stage.people.keys()]) if (this.stageOf.get(id) === stage.id) this.stageOf.delete(id);
    this.stages.delete(stage.id);
  }

  /** Sessions that ran too long, or whose expert did not come back. The caller closes them. */
  overdue() {
    return [...this.stages.values()].filter((stage) => this.now() > stage.ends + this.limits.extraMs || (stage.away !== null && this.now() - stage.away > this.limits.hostAwayMs));
  }

  /** What one person may know. Votes are only numbers, and who asked what is known to everybody in the session. */
  view(stage, userId) {
    return {
      session: stage.id, title: stage.title, started: stage.started, ends: stage.ends, now: this.now(),
      host: { id: stage.host.id, name: stage.host.name, online: stage.host.socket !== null, media: stage.host.media },
      people: [...stage.people.values()].filter((person) => person.socket).map(({ id, visit, name, xp, hand, speaks }) => ({ id, visit, name, xp, hand, speaks })),
      questions: stage.questions.map(({ votes, ...question }) => ({ ...question, votes: votes.size, voted: votes.has(userId) })),
    };
  }
}

module.exports = { Stages };
