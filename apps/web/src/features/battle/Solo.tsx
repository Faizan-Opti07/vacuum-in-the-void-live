import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { Board } from './Board'
import { chooseMoveSoon, type Level } from './computer'
import { saveMatch } from './matches'
import { Result, RoundList } from './Result'
import { giveUp, newBattle, otherSide, replay, type BlueMove, type Move, type RedMove, type Side } from './rules'

export const levelNames: Record<Level, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' }

/** A match against the computer. It is kept in this tab, so a reload does not end it. */
export interface SoloMatch { id: string; side: Side; level: Level; moves: Array<[RedMove, BlueMove]>; gaveUp: boolean }
const KEY = 'vitv-battle'
export const newSolo = (side: Side, level: Level): SoloMatch => ({ id: crypto.randomUUID?.() ?? `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, '0')}`, side, level, moves: [], gaveUp: false })
export function savedSolo(): SoloMatch | null {
  try {
    const match = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as SoloMatch | null
    return match && Array.isArray(match.moves) && (match.side === 'red' || match.side === 'blue') && match.level in levelNames ? match : null
  } catch { return null }
}
export function keepSolo(match: SoloMatch | null) {
  try { if (match) sessionStorage.setItem(KEY, JSON.stringify(match)); else sessionStorage.removeItem(KEY) } catch { /* Storage unavailable: the match lasts until the tab reloads. */ }
}

interface Props { match: SoloMatch; onChange: (match: SoloMatch | null) => void; onWatch: () => void; onSaved: () => void }

export function Solo({ match, onChange, onWatch, onSaved }: Props) {
  const { token } = useAuth()
  const { side, level, moves, gaveUp } = match
  const rounds = useMemo(() => replay(moves), [moves])
  const now = rounds.at(-1)?.after ?? newBattle()
  const battle = gaveUp ? giveUp(now, side) : now
  const [busy, setBusy] = useState(false)
  const thinking = useRef<Promise<Move> | null>(null)
  const over = battle.winner !== null

  // The computer chooses while the player is still thinking. It only knows the network, not the player's move.
  useEffect(() => {
    if (over) return
    let current = true
    setBusy(false)
    thinking.current = chooseMoveSoon(now, otherSide(side), level, () => !current)
    return () => { current = false }
    // One choice per round.
  }, [match.id, moves.length, over])

  async function move(mine: Move) {
    if (busy || !thinking.current) return
    setBusy(true)
    const turn = thinking.current
    const other = await turn
    if (turn !== thinking.current) return
    onChange({ ...match, moves: [...moves, side === 'red' ? [mine as RedMove, other as BlueMove] : [other as RedMove, mine as BlueMove]] })
  }

  const saved = useRef('')
  useEffect(() => {
    if (!over || !token || !moves.length || saved.current === match.id) return
    saved.current = match.id
    // Without the team's server there is no list of matches. The match itself does not need it.
    void saveMatch(token, { id: match.id, side, level, moves, gave_up: gaveUp }).then(onSaved).catch(() => undefined)
  }, [over, token, match, moves, side, level, gaveUp, onSaved])

  const again = (as: Side) => onChange(newSolo(as, level))
  const names = { red: 'Computer', blue: 'Computer', [side]: 'You' }
  return (
    <>
      <Board key={match.id} rounds={rounds} battle={battle} side={side} names={names} onMove={mine => void move(mine)} waiting={busy ? 'The computer is thinking…' : ''}
        intro={side === 'red' ? 'You can reach the website and send a fake email to the staff. Everything else is behind them.' : 'Red can reach the website and send a fake email to the staff. Everything else is behind them.'}
        tools={!over && <button type="button" className="battle-quit" onClick={() => { if (!moves.length) onChange(null); else if (window.confirm('Give up this match?')) onChange({ ...match, gaveUp: true }) }}>{moves.length ? 'Give up' : 'Back'}</button>}
        aside={over ? <Result battle={battle} rounds={rounds} side={side}>
          <button type="button" className="button primary" onClick={() => again(side)}>Play again</button>
          <button type="button" className="button secondary" onClick={() => again(otherSide(side))}>Swap sides</button>
          {rounds.length > 0 && <button type="button" className="button secondary" onClick={onWatch}>Watch again</button>}
          <button type="button" className="button secondary" onClick={() => onChange(null)}>New match</button>
          {!token && <p><Link to="/login" state={{ from: '/battle' }}>Sign in</Link> to keep this match in your list.</p>}
        </Result> : undefined} />
      <RoundList rounds={rounds} />
    </>
  )
}
