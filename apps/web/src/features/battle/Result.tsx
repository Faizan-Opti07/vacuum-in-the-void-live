import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Board } from './Board'
import { GOAL, otherSide, type Battle, type Outcome, type Side } from './rules'
import { advice, describe, leaks, placeNames } from './words'

export const sideNames: Record<Side, string> = { red: 'Red', blue: 'Blue' }

/** The end of a match: who has won, why, and where the data was lost. */
export function Result({ battle, rounds, side, children }: { battle: Battle; rounds: Outcome[]; side: Side | null; children: ReactNode }) {
  const winner = battle.winner!
  const why = battle.end === 'data' ? `Red stole ${GOAL} GB in ${rounds.length} rounds.` : battle.end === 'time' ? `The time is over, and Red stole only ${battle.stolen} of ${GOAL} GB.` : `${sideNames[otherSide(winner)]} gave up in round ${battle.round}.`
  const lost = leaks(rounds)
  return (
    <div className="battle-result">
      <h2 className={winner}>{side === null ? `${sideNames[winner]} wins` : winner === side ? 'You win' : 'You lose'}</h2>
      <p>{why}</p>
      {lost.length > 0 && <ul>{lost.map(({ at, gb }) => <li key={at}><span>{placeNames[at]}</span><i style={{ width: `${gb / lost[0].gb * 100}%` }} /><b>{gb} GB</b></li>)}</ul>}
      {battle.end !== 'gave-up' && <p className="battle-advice">{advice(battle, rounds)}</p>}
      <div>{children}</div>
    </div>
  )
}

/** Every round of a match in one line each. */
export function RoundList({ rounds }: { rounds: Outcome[] }) {
  if (!rounds.length) return null
  const at = (place: string | null) => place && <small>{place}</small>
  return (
    <section className="panel battle-log">
      <h2>Rounds</h2>
      <ol>
        {[...rounds].reverse().map(({ round, red, blue, result, taken, before }) => (
          <li key={round}>
            <b>{round}</b>
            <span className={`red ${result === 'done' || result === 'wait' ? '' : 'stopped'}`}>{describe(red, before).title}{at('at' in red ? placeNames[red.at] : null)}</span>
            <span className="blue">{describe(blue, before).title}{at('at' in blue ? placeNames[blue.at] : null)}</span>
            <em>{taken ? `−${taken} GB` : ''}</em>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Watch a finished match again, round by round. */
export function Replay({ rounds, end, names, onClose }: { rounds: Outcome[]; end: Battle; names: Record<Side, string>; onClose: () => void }) {
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(true)
  const finished = at >= rounds.length
  useEffect(() => {
    if (!playing || finished) return
    const timer = window.setTimeout(() => setAt(value => value + 1), at === 0 ? 900 : 4200)
    return () => window.clearTimeout(timer)
  }, [playing, finished, at])
  const shown = rounds.slice(0, at)
  const go = (to: number) => { setPlaying(false); setAt(Math.max(0, Math.min(rounds.length, to))) }
  return (
    <>
      <Board rounds={shown} battle={finished ? end : shown.at(-1)?.after ?? rounds[0].before} side={null} names={names} intro="The network before the first round."
        aside={<div className="battle-replay">
          <h2>Watch again</h2>
          <p>{finished ? 'This was the last round.' : at === 0 ? 'The first round starts in a moment.' : 'Look at what each side saw before it chose.'}</p>
          <div>
            <button type="button" className="button secondary" aria-label="Round back" disabled={at === 0} onClick={() => go(at - 1)}><ChevronLeft size={17} /></button>
            <button type="button" className="button secondary" onClick={() => { if (finished) setAt(0); setPlaying(finished || !playing) }}>{playing && !finished ? <><Pause size={15} />Pause</> : <><Play size={15} />{finished ? 'From the start' : 'Play'}</>}</button>
            <button type="button" className="button secondary" aria-label="Next round" disabled={finished} onClick={() => go(at + 1)}><ChevronRight size={17} /></button>
          </div>
          <button type="button" className="button primary full" onClick={onClose}><X size={15} />Close</button>
        </div>} />
      <RoundList rounds={shown} />
    </>
  )
}
