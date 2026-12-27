"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sealed = exports.sideOf = exports.running = exports.noDuel = void 0;
exports.nextDuel = nextDuel;
/*
 * A match between two people in a team room. Every action is a step, and the server puts all steps in one order.
 * Both browsers and the server go through the same steps, so all three always agree on the game.
 *
 * Nobody may see the other's move early. So each side first sends only a lock: the SHA-256 of the move and a secret number.
 * When both locks are there, both send the move itself, and everybody checks that it fits the lock.
 *
 * The backend uses a copy of this file, see rules.ts.
 */
const rules_1 = require("./rules");
const noDuel = () => ({ game: 0, red: '', blue: '', battle: (0, rules_1.newBattle)(), rounds: [], locks: {}, opened: {}, broken: [] });
exports.noDuel = noDuel;
const running = (duel) => duel.game > 0 && !duel.battle.winner;
exports.running = running;
const sideOf = (duel, user) => duel.red === user ? 'red' : duel.blue === user ? 'blue' : null;
exports.sideOf = sideOf;
/** What the lock is made of. The round is in it, so that an old lock is worth nothing. */
const sealed = (game, round, move, salt) => JSON.stringify([game, round, move.type, 'at' in move ? move.at : '', 'link' in move ? move.link : '', salt]);
exports.sealed = sealed;
const isMove = (value) => typeof value === 'object' && value !== null && typeof value.type === 'string';
/** The match after one more step. A step that is not allowed changes nothing. */
function nextDuel(duel, by, body, hash) {
    if (body.type === 'start') {
        if ((0, exports.running)(duel) || body.game !== duel.game + 1 || typeof body.other !== 'string' || body.other === by || (body.side !== 'red' && body.side !== 'blue'))
            return duel;
        return { ...(0, exports.noDuel)(), game: duel.game + 1, red: body.side === 'red' ? by : body.other, blue: body.side === 'blue' ? by : body.other };
    }
    // The server itself ends a match when it has taken somebody out of the room. Nobody wins then.
    if (by === 'server')
        return body.type === 'stop' && (0, exports.running)(duel) ? { ...(0, exports.noDuel)(), game: duel.game } : duel;
    const side = (0, exports.sideOf)(duel, by);
    if (!side || !(0, exports.running)(duel) || body.game !== duel.game)
        return duel;
    if (body.type === 'give-up')
        return { ...duel, battle: (0, rules_1.giveUp)(duel.battle, side) };
    if (body.round !== duel.battle.round)
        return duel;
    if (body.type === 'lock' && typeof body.hash === 'string' && !duel.locks[side])
        return { ...duel, broken: [], locks: { ...duel.locks, [side]: body.hash } };
    if (body.type !== 'open' || !duel.locks.red || !duel.locks.blue || duel.opened[side])
        return duel;
    const { move, salt } = body;
    const fits = isMove(move) && typeof salt === 'string' && hash((0, exports.sealed)(duel.game, duel.battle.round, move, salt)) === duel.locks[side] && (0, rules_1.movesOf)(duel.battle, side).some(item => (0, rules_1.sameMove)(item, move));
    const opened = { ...duel.opened, [side]: fits ? move : { type: 'wait' } };
    const broken = fits ? duel.broken : [...duel.broken, side];
    if (!opened.red || !opened.blue)
        return { ...duel, opened, broken };
    const outcome = (0, rules_1.play)(duel.battle, opened.red, opened.blue);
    return { ...duel, battle: outcome.after, rounds: [...duel.rounds, outcome], locks: {}, opened: {}, broken };
}
