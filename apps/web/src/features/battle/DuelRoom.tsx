import { useEffect, useReducer, useRef } from 'react'
import { useSharedActions } from '@/features/team/useShared'
import type { Member, TeamSession, TeamState } from '@/features/team/session'
import { sha256 } from '@/shared/sha256'
import { Board, emptyBoard } from './Board'
import { nextDuel, noDuel, running, sealed, sideOf, type Duel } from './duel'
import { Result, RoundList } from './Result'
import { otherSide, type Move, type Outcome, type Side } from './rules'
import { SideButtons } from './SideButtons'

/** The player's own move until both have chosen. Kept in this tab, so a reload does not lose it. */
interface Secret { room: string; game: number; round: number; move: Move; salt: string }
const KEY = 'vitv-battle-move'
const keep = (secret: Secret) => { try { sessionStorage.setItem(KEY, JSON.stringify(secret)) } catch { /* It stays in memory below. */ } }
function kept(): Secret | null { try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Secret | null } catch { return null } }

interface Props { session: TeamSession; state: TeamState; mate: Member | null; onWatch: (rounds: Outcome[], duel: Duel, names: Record<Side, string>) => void }

/** Red vs Blue between two people in a team room. */
export function DuelRoom({ session, state, mate, onWatch }: Props) {
  const [, refresh] = useReducer((count: number) => count + 1, 0)
  const box = useRef(noDuel())
  const secret = useRef<Secret | null>(null)
  secret.current ??= kept()
  const send = useSharedActions('battle', (body, { who }) => { box.current = nextDuel(box.current, who, body, sha256); refresh() })
  const duel = box.current
  const { game, battle, rounds, locks, opened } = duel
  const side = sideOf(duel, session.me)
  const other = side && otherSide(side)

  // Both have chosen: now the move itself may be seen. Without the secret, for example on another computer, the round is lost.
  const both = locks.red !== undefined && locks.blue !== undefined
  const sent = useRef('')
  useEffect(() => {
    const turn = `${game}:${battle.round}`
    if (!side || !both || opened[side] || sent.current === turn) return
    sent.current = turn
    const mine = secret.current
    const fits = mine && mine.room === session.room && mine.game === game && mine.round === battle.round
    send({ type: 'open', game, round: battle.round, move: fits ? mine.move : null, salt: fits ? mine.salt : '' })
  }, [side, both, opened, game, battle.round, session.room, send])

  function choose(move: Move) {
    const salt = [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('')
    secret.current = { room: session.room, game, round: battle.round, move, salt }
    keep(secret.current)
    send({ type: 'lock', game, round: battle.round, hash: sha256(sealed(game, battle.round, move, salt)) })
  }
  const start = (as: Side) => { if (mate) send({ type: 'start', side: as, other: mate.id, game: game + 1 }) }
  const name = mate?.name ?? 'Your friend'

  if (!game || !side) return (
    <Board {...emptyBoard} side={null} names={{ red: '–', blue: '–' }} intro="Red wants 15 GB of data. Blue has to hold out for 10 rounds."
      aside={mate ? <div className="battle-start"><h2>{mate.name} is here</h2><p>Choose your side. {mate.name} gets the other one, and the match starts.</p><SideButtons onChoose={start} /></div>
        : <div className="battle-start"><h2>Waiting for your friend</h2><p>Send the invite link. The match can start as soon as your friend is here.</p></div>} />
  )
  const names = { red: name, blue: name, [side]: 'You' }
  const waiting = session.waiting.some(step => step.ch === 'battle') || locks[side] ? both ? '…' : `Waiting for ${name}…` : ''
  const lost = duel.broken.length ? duel.broken.includes(side) ? 'Your last move could not be read, so it counted as waiting.' : `${name}’s last move did not fit what was locked, so it counted as waiting.` : ''
  return (
    <>
      <Board key={game} rounds={rounds} battle={battle} side={side} names={names} onMove={choose} waiting={waiting}
        intro={side === 'red' ? 'You can reach the website and send a fake email to the staff. Everything else is behind them.' : 'Red can reach the website and send a fake email to the staff. Everything else is behind them.'}
        tools={running(duel) && <button type="button" className="battle-quit" onClick={() => { if (window.confirm(`Give up? ${name} wins then.`)) send({ type: 'give-up', game }) }}>Give up</button>}
        aside={battle.winner ? <Result battle={battle} rounds={rounds} side={side}>
          {mate && <button type="button" className="button primary" onClick={() => start(otherSide(side))}>Play again, swap sides</button>}
          {mate && <button type="button" className="button secondary" onClick={() => start(side)}>Same sides</button>}
          {rounds.length > 0 && <button type="button" className="button secondary" onClick={() => onWatch(rounds, duel, names)}>Watch again</button>}
        </Result> : undefined} />
      {running(duel) && (lost || (other && locks[other] && !locks[side]) || (mate && !mate.online)) && <p className="battle-hint" role="status">{mate && !mate.online ? `${name} has lost the connection. The match goes on when they are back.` : lost || `${name} has chosen.`}</p>}
      <RoundList rounds={rounds} />
    </>
  )
}
