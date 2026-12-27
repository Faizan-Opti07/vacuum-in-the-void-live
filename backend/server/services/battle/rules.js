"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.giveUp = exports.play = exports.targetOf = exports.sameMove = exports.movesOf = exports.wayTo = exports.otherSide = exports.newBattle = exports.WARNED = exports.MAX_CUTS = exports.cuttable = exports.links = exports.machines = exports.VALUE = exports.GOAL = exports.ROUNDS = void 0;
exports.redMoves = redMoves;
exports.blueMoves = blueMoves;
exports.resolve = resolve;
exports.replay = replay;
exports.ROUNDS = 10;
/** Red wins with this many gigabytes. */
exports.GOAL = 15;
/** What Red carries out of a machine in every round that Red holds it. */
exports.VALUE = { web: 1, pc: 1, files: 2, db: 3 };
exports.machines = ['web', 'pc', 'files', 'db'];
exports.links = {
    'net-web': ['net', 'web'], 'net-pc': ['net', 'pc'], 'web-files': ['web', 'files'], 'pc-files': ['pc', 'files'], 'web-db': ['web', 'db'], 'files-db': ['files', 'db'],
};
/** The website has to stay online, staff need their mail, and the shop reads from the database. */
exports.cuttable = ['web-files', 'pc-files', 'files-db'];
exports.MAX_CUTS = 2;
/** How many rounds a warning helps. */
exports.WARNED = 3;
const newBattle = () => ({ round: 1, held: { web: 0, pc: 0, files: 0, db: 0 }, passwords: false, flaw: false, patched: [], mfa: [], cut: [], warnedUntil: 0, stolen: 0, winner: null, end: null });
exports.newBattle = newBattle;
const otherSide = (side) => side === 'red' ? 'blue' : 'red';
exports.otherSide = otherSide;
/** Every way into a machine. The mail link is missing: it only carries mail, so it needs a fake email. */
const ways = Object.fromEntries(exports.machines.map(at => [at, Object.keys(exports.links)
        .filter(link => link !== 'net-pc' && exports.links[link].includes(at))
        .map(link => ({ link, from: exports.links[link].find(place => place !== at) }))]));
/** The way Red can use now to get to this machine, or null. */
const wayTo = (state, at) => ways[at].find(({ from, link }) => (from === 'net' || state.held[from] > 0) && !state.cut.includes(link)) ?? null;
exports.wayTo = wayTo;
/** Every move Red can try now. What Blue has already closed for good is left out. */
function redMoves(state) {
    if (state.winner)
        return [];
    const moves = [];
    if (!state.held.pc && state.warnedUntil < state.round)
        moves.push({ type: 'phish' });
    for (const at of exports.machines) {
        if (state.held[at]) {
            if (!state.passwords)
                moves.push({ type: 'dump', at });
            if (state.held[at] === 1)
                moves.push({ type: 'hide', at });
        }
        else if ((0, exports.wayTo)(state, at)) {
            if (state.flaw || !state.patched.includes(at))
                moves.push({ type: 'exploit', at });
            if (state.passwords && !state.mfa.includes(at))
                moves.push({ type: 'login', at });
        }
    }
    if (!state.flaw)
        moves.push({ type: 'prepare' });
    return [...moves, { type: 'wait' }];
}
function blueMoves(state) {
    if (state.winner)
        return [];
    const moves = [];
    for (const at of exports.machines) {
        moves.push({ type: 'watch', at });
        if (!state.patched.includes(at))
            moves.push({ type: 'patch', at });
        if (!state.mfa.includes(at))
            moves.push({ type: 'mfa', at });
        if (state.held[at])
            moves.push({ type: 'restore', at });
    }
    if (state.cut.length < exports.MAX_CUTS)
        for (const link of exports.cuttable)
            if (!state.cut.includes(link))
                moves.push({ type: 'cut', link });
    if (state.warnedUntil < state.round)
        moves.push({ type: 'warn' });
    if (state.passwords)
        moves.push({ type: 'reset' });
    return [...moves, { type: 'wait' }];
}
const movesOf = (state, side) => side === 'red' ? redMoves(state) : blueMoves(state);
exports.movesOf = movesOf;
const sameMove = (a, b) => a.type === b.type && ('at' in a ? a.at : 0) === ('at' in b ? b.at : 0) && ('link' in a ? a.link : 0) === ('link' in b ? b.link : 0);
exports.sameMove = sameMove;
/** A move that came from outside, or `wait` when it is not possible now. */
const legal = (moves, move) => moves.find(item => typeof move === 'object' && move !== null && (0, exports.sameMove)(item, move)) ?? moves.find(item => item.type === 'wait');
/** Where Red's move happens. */
const targetOf = (move) => move.type === 'phish' ? 'pc' : 'at' in move ? move.at : null;
exports.targetOf = targetOf;
/** One round. A move that is not possible now counts as waiting. */
const play = (state, red, blue) => resolve(state, legal(redMoves(state), red), legal(blueMoves(state), blue));
exports.play = play;
/**
 * What two possible moves do together. Blue's protection works at once, so it also stops Red's move of the same round.
 * Restoring a machine takes the whole round: Red can still use it to move on.
 */
function resolve(state, red, blue) {
    const next = { ...state, held: { ...state.held }, patched: [...state.patched], mfa: [...state.mfa], cut: [...state.cut] };
    if (blue.type === 'patch')
        next.patched.push(blue.at);
    if (blue.type === 'mfa')
        next.mfa.push(blue.at);
    if (blue.type === 'cut')
        next.cut.push(blue.link);
    if (blue.type === 'warn')
        next.warnedUntil = state.round + exports.WARNED - 1;
    if (blue.type === 'reset')
        next.passwords = false;
    const at = (0, exports.targetOf)(red);
    const breaksIn = red.type === 'exploit' || red.type === 'login';
    const way = red.type === 'phish' ? { from: 'net', link: 'net-pc' } : at && breaksIn ? (0, exports.wayTo)(next, at) : null;
    let result = red.type === 'wait' ? 'wait' : 'done';
    if (at) {
        // In the logs, somebody with a real password looks like any other member of the staff.
        if (blue.type === 'watch' && blue.at === at && red.type !== 'login')
            result = 'caught';
        else if (red.type === 'phish')
            result = next.warnedUntil >= state.round ? 'warned' : 'done';
        else if (breaksIn && !way)
            result = 'cut';
        else if (red.type === 'exploit' && next.patched.includes(at) && !state.flaw)
            result = 'patched';
        else if (red.type === 'login' && !next.passwords)
            result = 'reset';
        else if (red.type === 'login' && next.mfa.includes(at))
            result = 'mfa';
    }
    if (red.type === 'prepare')
        next.flaw = true;
    // The unknown flaw is only spent where the known ones do not work any more.
    if (red.type === 'exploit' && next.patched.includes(red.at) && result !== 'cut')
        next.flaw = false;
    if (at && result === 'caught')
        next.held[at] = 0; // the back door is found too
    if (at && result === 'done') {
        if (red.type === 'dump')
            next.passwords = true;
        else
            next.held[at] = red.type === 'hide' ? 2 : 1;
    }
    let restored = null;
    if (blue.type === 'restore') {
        restored = next.held[blue.at] === 2 ? 'back-door' : 'out';
        next.held[blue.at] = next.held[blue.at] === 2 ? 1 : 0;
    }
    const taken = exports.machines.reduce((sum, machine) => sum + (next.held[machine] ? exports.VALUE[machine] : 0), 0);
    next.stolen = Math.min(exports.GOAL, state.stolen + taken);
    next.round = state.round + 1;
    if (next.stolen >= exports.GOAL) {
        next.winner = 'red';
        next.end = 'data';
    }
    else if (next.round > exports.ROUNDS) {
        next.winner = 'blue';
        next.end = 'time';
    }
    return { round: state.round, red, blue, result, way: way ?? (at && breaksIn ? (0, exports.wayTo)(state, at) : null), restored, taken, before: state, after: next };
}
/** Plays a list of moves again: for a page that was reloaded, for watching an old game and for the server. */
function replay(moves) {
    const rounds = [];
    let state = (0, exports.newBattle)();
    for (const [red, blue] of moves) {
        if (state.winner)
            break;
        rounds.push((0, exports.play)(state, red, blue));
        state = rounds[rounds.length - 1].after;
    }
    return rounds;
}
const giveUp = (state, side) => state.winner ? state : { ...state, winner: (0, exports.otherSide)(side), end: 'gave-up' };
exports.giveUp = giveUp;
