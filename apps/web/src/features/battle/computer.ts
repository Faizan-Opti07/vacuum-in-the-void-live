/* The computer player. It sees only what a person sees: the network, never the move the other side has chosen. */
import { blueMoves, GOAL, redMoves, resolve, wayTo, VALUE, type Battle, type BlueMove, type Machine, type Move, type RedMove, type Side } from './rules'

export type Level = 'easy' | 'normal' | 'hard'
type Random = () => number

/** What a move is worth at first sight: a start value and an extra for the gigabytes of the machine. */
const LOOKS = {
  exploit: [3, 2], login: [4, 2], phish: [4, 0], dump: [3, 0], hide: [1, 1], prepare: [.4, 1.6],
  restore: [2, 3], restoreDoor: [2, 1.5], patch: [1.5, 1], mfa: [.5, .3], mfaNow: [1.6, .8], watch: [1, 1], watchHeld: [1, .6], cut: [1, 0], warn: [1.5, 0], reset: [3, 0], idle: [.05, 0],
}

function weight(state: Battle, move: Move): number {
  const look = (name: keyof typeof LOOKS, times = 'at' in move ? VALUE[move.at] : 1) => LOOKS[name][0] + LOOKS[name][1] * times
  /** Red could act there in this round. */
  const open = (at: Machine) => state.held[at] > 0 || wayTo(state, at) !== null || (at === 'pc' && state.warnedUntil < state.round)
  switch (move.type) {
    case 'prepare': return look('prepare', state.patched.length)
    case 'restore': return look(state.held[move.at] === 2 ? 'restoreDoor' : 'restore')
    case 'patch': return state.held[move.at] || !open(move.at) ? look('patch') / 4 : look('patch')
    case 'mfa': return look(state.passwords && !state.held[move.at] ? 'mfaNow' : 'mfa')
    case 'watch': return !open(move.at) ? 0 : look(state.held[move.at] ? 'watchHeld' : 'watch')
    case 'warn': return state.held.pc ? look('idle') : look('warn')
    case 'wait': return look('idle')
    default: return look(move.type)
  }
}
function pick<M>(moves: M[], weights: number[], random: Random): M {
  let left = random() * weights.reduce((sum, value) => sum + value, 0)
  for (let i = 0; i < moves.length; i += 1) { left -= weights[i]; if (left <= 0) return moves[i] }
  return moves[moves.length - 1]
}
/** `sharp` 1 often takes a weak move, 3 nearly always a sensible one. */
export const glance = <M extends Move>(state: Battle, moves: M[], random: Random, sharp: number) => pick(moves, moves.map(move => weight(state, move) ** sharp), random)

/** 1 when Red wins, 0 when Blue wins. The stolen data counts a little, so that it also plays well when it is losing. */
function quickGame(state: Battle, random: Random) {
  let now = state
  while (!now.winner) now = resolve(now, glance(now, redMoves(now), random, 3), glance(now, blueMoves(now), random, 3)).after
  return (now.winner === 'red' ? .92 : 0) + .08 * now.stolen / GOAL
}

/**
 * Both sides choose at the same time, so there is often no single best move: whoever always does the same is easy to read.
 * This looks for a good mixture. Again and again each side answers what the other has done so far.
 */
function mixture(table: number[][], side: Side, turns = 400): number[] {
  const [rows, columns] = [table.length, table[0].length]
  const [red, blue] = [new Array<number>(rows).fill(0), new Array<number>(columns).fill(0)]
  const [forRed, forBlue] = [new Array<number>(rows).fill(0), new Array<number>(columns).fill(0)]
  for (let turn = 0; turn < turns; turn += 1) {
    const r = forRed.indexOf(Math.max(...forRed))
    const b = forBlue.indexOf(Math.min(...forBlue))
    red[r] += 1; blue[b] += 1
    for (let i = 0; i < rows; i += 1) forRed[i] += table[i][b]
    for (let i = 0; i < columns; i += 1) forBlue[i] += table[r][i]
  }
  // What was only tried at the beginning, before it knew better, does not count.
  return (side === 'red' ? red : blue).map(count => count < turns * .03 ? 0 : count)
}

const GAMES: Record<Exclude<Level, 'easy'>, number> = { normal: 2, hard: 14 }
/** How often it just does something. Attacking is easier than defending for a beginner, so a weak attacker has to slip up more often. */
const SLIPS: Record<Side, Record<Level, number>> = { red: { easy: .75, normal: .4, hard: 0 }, blue: { easy: 0, normal: 0, hard: 0 } }

/** Thinks about one move, and stops for a moment after every bit of work so that the page can go on. */
function* think(state: Battle, side: Side, level: Level, random: Random): Generator<undefined, Move> {
  const every: Move[] = side === 'red' ? redMoves(state) : blueMoves(state)
  if (random() < SLIPS[side][level]) return every[Math.floor(random() * every.length)]
  if (level === 'easy') return glance(state, every, random, side === 'red' ? 1 : 1.4)
  // Moves that cannot help now, like watching a machine nobody can reach, are not worth a thought.
  const useful = <M extends Move>(moves: M[]) => moves.filter(move => weight(state, move) > 0)
  const [reds, blues]: [RedMove[], BlueMove[]] = [useful(redMoves(state)), useful(blueMoves(state))]
  const own: Move[] = side === 'red' ? reds : blues
  const table: number[][] = []
  for (const red of reds) {
    const row: number[] = []
    for (const blue of blues) {
      const { after } = resolve(state, red, blue)
      let sum = 0
      for (let i = 0; i < GAMES[level]; i += 1) sum += quickGame(after, random)
      row.push(sum / GAMES[level])
      yield
    }
    table.push(row)
  }
  return pick(own, mixture(table, side), random)
}

export function chooseMove(state: Battle, side: Side, level: Level, random: Random = Math.random): Move {
  const thinking = think(state, side, level, random)
  for (;;) { const step = thinking.next(); if (step.done) return step.value }
}

/** The same without holding up the page. It starts while the other side is still choosing, so it cannot know that move. With `stopped` it gives up. */
export async function chooseMoveSoon(state: Battle, side: Side, level: Level, stopped = () => false): Promise<Move> {
  const thinking = think(state, side, level, Math.random)
  for (;;) {
    const until = performance.now() + 8
    while (performance.now() < until) { const step = thinking.next(); if (step.done) return step.value }
    await new Promise(resume => setTimeout(resume, 4))
    if (stopped()) return { type: 'wait' }
  }
}
