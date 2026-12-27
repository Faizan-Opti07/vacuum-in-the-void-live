// The referee of Red vs Blue. A browser could claim anything, so the server follows every match in a team room itself
// and saves only what it has seen. The rules are the same as on the website, see services/battle.
const { createHash } = require('node:crypto');
const { nextDuel, noDuel, running, sideOf } = require('../services/battle/duel');
const battleModel = require('../models/battleModel');
const { RoomError } = require('./rooms');

const BATTLE_LAB = 'red-vs-blue';
const hash = (text) => createHash('sha256').update(text).digest('hex');

class Referee {
  #duels = new WeakMap(); // room -> its match

  duelIn(room) {
    const known = this.#duels.get(room);
    return known?.run === room.run ? known.duel : noDuel();
  }

  /** Before a step is accepted: does it belong in this room, and is the opponent there? */
  check(room, userId, { ch, body }) {
    if ((ch === 'battle') !== (room.lab === BATTLE_LAB)) throw new RoomError('bad', 'That does not belong in this room.');
    if (ch === 'battle' && body.type === 'start' && (body.other === userId || !room.members.has(body.other))) throw new RoomError('away', 'Your opponent is not in the room.');
  }

  /** After a step. Returns the match if this step has finished it. A match that ended before its first round is not worth keeping. */
  follow(room, step) {
    if (step.ch !== 'battle') return null;
    const before = this.duelIn(room);
    const duel = nextDuel(before, step.by, step.body, hash);
    this.#duels.set(room, { run: room.run, duel });
    return running(before) && duel.battle.winner && duel.rounds.length ? duel : null;
  }

  /** The last step for somebody who goes away in the middle of a match: that counts as giving up, unless they were taken out. */
  farewell(room, userId, counts) {
    const duel = this.duelIn(room);
    if (!running(duel) || !sideOf(duel, userId)) return null;
    return { by: counts ? userId : 'server', step: { id: `end-${duel.game}`, run: room.run, ch: 'battle', body: { type: counts ? 'give-up' : 'stop', game: duel.game } } };
  }

  save(duel) {
    return battleModel.save({ red: duel.red, blue: duel.blue, battle: duel.battle, moves: duel.rounds.map(({ red, blue }) => [red, blue]) });
  }
}

module.exports = { Referee, BATTLE_LAB };
