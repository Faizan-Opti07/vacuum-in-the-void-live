/*
 * A match between two people in a team room. Every action is a step, and the server puts all steps in one order.
 * Both browsers and the server go through the same steps, so all three always agree on the game.
 *
 * Nobody may see the other's move early. So each side first sends only a lock: the SHA-256 of the move and a secret number.
 * When both locks are there, both send the move itself, and everybody checks that it fits the lock.
 *
 * The backend uses a copy of this file, see rules.ts.
 */
import { giveUp, movesOf, newBattle, play, sameMove, type Battle, type Move, type Outcome, type Side } from './rules'

export interface Duel {
  /** Counts the matches in this room. 0: none yet. */
  game: number
  /** User ids. */
  red: string
  blue: string
  battle: Battle
  rounds: Outcome[]
  locks: Partial<Record<Side, string>>
  opened: Partial<Record<Side, Move>>
  /** Whose move did not fit the lock or came from an impossible place in the last round. It counted as waiting. */
  broken: Side[]
}
export const noDuel = (): Duel => ({ game: 0, red: '', blue: '', battle: newBattle(), rounds: [], locks: {}, opened: {}, broken: [] })
export const running = (duel: Duel) => duel.game > 0 && !duel.battle.winner
export const sideOf = (duel: Duel, user: string): Side | null => duel.red === user ? 'red' : duel.blue === user ? 'blue' : null

/** What the lock is made of. The round is in it, so that an old lock is worth nothing. */
export const sealed = (game: number, round: number, move: Move, salt: string) => JSON.stringify([game, round, move.type, 'at' in move ? move.at : '', 'link' in move ? move.link : '', salt])

const isMove = (value: unknown): value is Move => typeof value === 'object' && value !== null && typeof (value as Move).type === 'string'

/** The match after one more step. A step that is not allowed changes nothing. */
export function nextDuel(duel: Duel, by: string, body: Record<string, unknown>, hash: (text: string) => string): Duel {
  if (body.type === 'start') {
    if (running(duel) || body.game !== duel.game + 1 || typeof body.other !== 'string' || body.other === by || (body.side !== 'red' && body.side !== 'blue')) return duel
    return { ...noDuel(), game: duel.game + 1, red: body.side === 'red' ? by : body.other, blue: body.side === 'blue' ? by : body.other }
  }
  // The server itself ends a match when it has taken somebody out of the room. Nobody wins then.
  if (by === 'server') return body.type === 'stop' && running(duel) ? { ...noDuel(), game: duel.game } : duel
  const side = sideOf(duel, by)
  if (!side || !running(duel) || body.game !== duel.game) return duel
  if (body.type === 'give-up') return { ...duel, battle: giveUp(duel.battle, side) }
  if (body.round !== duel.battle.round) return duel
  if (body.type === 'lock' && typeof body.hash === 'string' && !duel.locks[side]) return { ...duel, broken: [], locks: { ...duel.locks, [side]: body.hash } }
  if (body.type !== 'open' || !duel.locks.red || !duel.locks.blue || duel.opened[side]) return duel

  const { move, salt } = body
  const fits = isMove(move) && typeof salt === 'string' && hash(sealed(duel.game, duel.battle.round, move, salt)) === duel.locks[side] && movesOf(duel.battle, side).some(item => sameMove(item, move))
  const opened = { ...duel.opened, [side]: fits ? move : { type: 'wait' } }
  const broken = fits ? duel.broken : [...duel.broken, side]
  if (!opened.red || !opened.blue) return { ...duel, opened, broken }
  const outcome = play(duel.battle, opened.red, opened.blue)
  return { ...duel, battle: outcome.after, rounds: [...duel.rounds, outcome], locks: {}, opened: {}, broken }
}
