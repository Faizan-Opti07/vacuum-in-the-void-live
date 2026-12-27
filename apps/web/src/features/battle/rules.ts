/*
 * Red vs Blue: the rules. One side attacks the network of NovaTech, the other side defends it.
 * Both choose one move in secret, then both moves happen. No page code and no chance in here,
 * so everybody who knows the same moves sees the same game.
 *
 * The backend plays every finished game again before it saves it. After a change here run
 * `npm run rules --workspace=@vacuum/web`, which renews its copy.
 */
export type Side = 'red' | 'blue'
export type Machine = 'web' | 'pc' | 'files' | 'db'
export type Place = 'net' | Machine
export type LinkId = 'net-web' | 'net-pc' | 'web-files' | 'pc-files' | 'web-db' | 'files-db'

export const ROUNDS = 10
/** Red wins with this many gigabytes. */
export const GOAL = 15
/** What Red carries out of a machine in every round that Red holds it. */
export const VALUE: Record<Machine, number> = { web: 1, pc: 1, files: 2, db: 3 }
export const machines: Machine[] = ['web', 'pc', 'files', 'db']
export const links: Record<LinkId, [Place, Place]> = {
  'net-web': ['net', 'web'], 'net-pc': ['net', 'pc'], 'web-files': ['web', 'files'], 'pc-files': ['pc', 'files'], 'web-db': ['web', 'db'], 'files-db': ['files', 'db'],
}
/** The website has to stay online, staff need their mail, and the shop reads from the database. */
export const cuttable: LinkId[] = ['web-files', 'pc-files', 'files-db']
export const MAX_CUTS = 2
/** How many rounds a warning helps. */
export const WARNED = 3

export type RedMove = { type: 'exploit' | 'login' | 'dump' | 'hide'; at: Machine } | { type: 'phish' | 'prepare' | 'wait' }
export type BlueMove = { type: 'patch' | 'mfa' | 'restore' | 'watch'; at: Machine } | { type: 'cut'; link: LinkId } | { type: 'warn' | 'reset' | 'wait' }
export type Move = RedMove | BlueMove

export interface Battle {
  round: number
  /** 0: Red is not there. 1: Red is in. 2: Red is in and has a back door. */
  held: Record<Machine, 0 | 1 | 2>
  /** Red knows passwords of the staff. */
  passwords: boolean
  /** Red has a flaw that nobody knows yet. It works once, also on a machine with all updates. */
  flaw: boolean
  patched: Machine[]
  mfa: Machine[]
  cut: LinkId[]
  /** The staff do not fall for fake emails up to this round. */
  warnedUntil: number
  stolen: number
  winner: Side | null
  end: 'data' | 'time' | 'gave-up' | null
}
export const newBattle = (): Battle => ({ round: 1, held: { web: 0, pc: 0, files: 0, db: 0 }, passwords: false, flaw: false, patched: [], mfa: [], cut: [], warnedUntil: 0, stolen: 0, winner: null, end: null })
export const otherSide = (side: Side): Side => side === 'red' ? 'blue' : 'red'

export interface Way { from: Place; link: LinkId }
/** Every way into a machine. The mail link is missing: it only carries mail, so it needs a fake email. */
const ways = Object.fromEntries(machines.map(at => [at, (Object.keys(links) as LinkId[])
  .filter(link => link !== 'net-pc' && links[link].includes(at))
  .map(link => ({ link, from: links[link].find(place => place !== at)! }))])) as Record<Machine, Way[]>
/** The way Red can use now to get to this machine, or null. */
export const wayTo = (state: Battle, at: Machine): Way | null => ways[at].find(({ from, link }) => (from === 'net' || state.held[from] > 0) && !state.cut.includes(link)) ?? null

/** Every move Red can try now. What Blue has already closed for good is left out. */
export function redMoves(state: Battle): RedMove[] {
  if (state.winner) return []
  const moves: RedMove[] = []
  if (!state.held.pc && state.warnedUntil < state.round) moves.push({ type: 'phish' })
  for (const at of machines) {
    if (state.held[at]) {
      if (!state.passwords) moves.push({ type: 'dump', at })
      if (state.held[at] === 1) moves.push({ type: 'hide', at })
    } else if (wayTo(state, at)) {
      if (state.flaw || !state.patched.includes(at)) moves.push({ type: 'exploit', at })
      if (state.passwords && !state.mfa.includes(at)) moves.push({ type: 'login', at })
    }
  }
  if (!state.flaw) moves.push({ type: 'prepare' })
  return [...moves, { type: 'wait' }]
}
export function blueMoves(state: Battle): BlueMove[] {
  if (state.winner) return []
  const moves: BlueMove[] = []
  for (const at of machines) {
    moves.push({ type: 'watch', at })
    if (!state.patched.includes(at)) moves.push({ type: 'patch', at })
    if (!state.mfa.includes(at)) moves.push({ type: 'mfa', at })
    if (state.held[at]) moves.push({ type: 'restore', at })
  }
  if (state.cut.length < MAX_CUTS) for (const link of cuttable) if (!state.cut.includes(link)) moves.push({ type: 'cut', link })
  if (state.warnedUntil < state.round) moves.push({ type: 'warn' })
  if (state.passwords) moves.push({ type: 'reset' })
  return [...moves, { type: 'wait' }]
}
export const movesOf = (state: Battle, side: Side): Move[] => side === 'red' ? redMoves(state) : blueMoves(state)
export const sameMove = (a: Move, b: Move) => a.type === b.type && ('at' in a ? a.at : 0) === ('at' in b ? b.at : 0) && ('link' in a ? a.link : 0) === ('link' in b ? b.link : 0)
/** A move that came from outside, or `wait` when it is not possible now. */
const legal = <M extends Move>(moves: M[], move: unknown): M => moves.find(item => typeof move === 'object' && move !== null && sameMove(item, move as Move)) ?? moves.find(item => item.type === 'wait')!

/** Where Red's move happens. */
export const targetOf = (move: RedMove): Machine | null => move.type === 'phish' ? 'pc' : 'at' in move ? move.at : null

export type RedResult = 'done' | 'caught' | 'patched' | 'mfa' | 'warned' | 'reset' | 'cut' | 'wait'
export interface Outcome {
  round: number
  red: RedMove
  blue: BlueMove
  result: RedResult
  /** The way of Red's attack. */
  way: Way | null
  /** Blue restored a machine: Red lost it, or only the back door. */
  restored: 'out' | 'back-door' | null
  /** Gigabytes that left in this round. */
  taken: number
  before: Battle
  after: Battle
}

/** One round. A move that is not possible now counts as waiting. */
export const play = (state: Battle, red: unknown, blue: unknown) => resolve(state, legal(redMoves(state), red), legal(blueMoves(state), blue))

/**
 * What two possible moves do together. Blue's protection works at once, so it also stops Red's move of the same round.
 * Restoring a machine takes the whole round: Red can still use it to move on.
 */
export function resolve(state: Battle, red: RedMove, blue: BlueMove): Outcome {
  const next: Battle = { ...state, held: { ...state.held }, patched: [...state.patched], mfa: [...state.mfa], cut: [...state.cut] }
  if (blue.type === 'patch') next.patched.push(blue.at)
  if (blue.type === 'mfa') next.mfa.push(blue.at)
  if (blue.type === 'cut') next.cut.push(blue.link)
  if (blue.type === 'warn') next.warnedUntil = state.round + WARNED - 1
  if (blue.type === 'reset') next.passwords = false

  const at = targetOf(red)
  const breaksIn = red.type === 'exploit' || red.type === 'login'
  const way: Way | null = red.type === 'phish' ? { from: 'net', link: 'net-pc' } : at && breaksIn ? wayTo(next, at) : null
  let result: RedResult = red.type === 'wait' ? 'wait' : 'done'
  if (at) {
    // In the logs, somebody with a real password looks like any other member of the staff.
    if (blue.type === 'watch' && blue.at === at && red.type !== 'login') result = 'caught'
    else if (red.type === 'phish') result = next.warnedUntil >= state.round ? 'warned' : 'done'
    else if (breaksIn && !way) result = 'cut'
    else if (red.type === 'exploit' && next.patched.includes(at) && !state.flaw) result = 'patched'
    else if (red.type === 'login' && !next.passwords) result = 'reset'
    else if (red.type === 'login' && next.mfa.includes(at)) result = 'mfa'
  }
  if (red.type === 'prepare') next.flaw = true
  // The unknown flaw is only spent where the known ones do not work any more.
  if (red.type === 'exploit' && next.patched.includes(red.at) && result !== 'cut') next.flaw = false
  if (at && result === 'caught') next.held[at] = 0 // the back door is found too
  if (at && result === 'done') {
    if (red.type === 'dump') next.passwords = true
    else next.held[at] = red.type === 'hide' ? 2 : 1
  }

  let restored: Outcome['restored'] = null
  if (blue.type === 'restore') {
    restored = next.held[blue.at] === 2 ? 'back-door' : 'out'
    next.held[blue.at] = next.held[blue.at] === 2 ? 1 : 0
  }

  const taken = machines.reduce((sum, machine) => sum + (next.held[machine] ? VALUE[machine] : 0), 0)
  next.stolen = Math.min(GOAL, state.stolen + taken)
  next.round = state.round + 1
  if (next.stolen >= GOAL) { next.winner = 'red'; next.end = 'data' } else if (next.round > ROUNDS) { next.winner = 'blue'; next.end = 'time' }
  return { round: state.round, red, blue, result, way: way ?? (at && breaksIn ? wayTo(state, at) : null), restored, taken, before: state, after: next }
}

/** Plays a list of moves again: for a page that was reloaded, for watching an old game and for the server. */
export function replay(moves: Array<[unknown, unknown]>): Outcome[] {
  const rounds: Outcome[] = []
  let state = newBattle()
  for (const [red, blue] of moves) {
    if (state.winner) break
    rounds.push(play(state, red, blue))
    state = rounds[rounds.length - 1].after
  }
  return rounds
}
export const giveUp = (state: Battle, side: Side): Battle => state.winner ? state : { ...state, winner: otherSide(side), end: 'gave-up' }
