import { Lightbulb } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { prefersStill } from '@/shared/motion/prefersStill'
import { usePhone } from '@/shared/usePhone'
import { BattleMap, TRAVEL_MS } from './BattleMap'
import { MovePicker } from './MovePicker'
import { GOAL, newBattle, ROUNDS, type Battle, type Machine, type Move, type Outcome, type Side } from './rules'
import { reference, referenceLink, tell } from './words'

const LAND_MS = 1200

/** Plays the newest round: first the attack is on its way, then everybody sees what became of it. */
function useNewest(rounds: Outcome[], map: RefObject<SVGSVGElement | null>) {
  const [phase, setPhase] = useState<'still' | 'travel' | 'land'>('still')
  const seen = useRef(rounds.length)
  const isNew = rounds.length > seen.current
  useEffect(() => {
    const forward = rounds.length > seen.current
    seen.current = rounds.length
    if (!forward) return
    // On a phone the moves are below the map: go back up to see what happens.
    if (map.current && map.current.getBoundingClientRect().top < 0) map.current.scrollIntoView({ behavior: prefersStill() ? 'auto' : 'smooth', block: 'start' })
    if (prefersStill()) return
    setPhase('travel')
    const land = window.setTimeout(() => setPhase('land'), TRAVEL_MS)
    const still = window.setTimeout(() => setPhase('still'), TRAVEL_MS + LAND_MS)
    return () => { window.clearTimeout(land); window.clearTimeout(still); setPhase('still') }
  }, [rounds.length, map])
  return isNew && !prefersStill() ? 'travel' : phase
}

function Reference({ outcome }: { outcome: Outcome }) {
  const ids = [reference(outcome.red), reference(outcome.blue)].filter(id => id !== null)
  return <>{ids.map(id => <a key={id} href={referenceLink(id)} target="_blank" rel="noreferrer" title="Read about it in MITRE ATT&CK">{id}</a>)}</>
}

interface Props {
  rounds: Outcome[]
  battle: Battle
  /** The side of the player, or null for somebody who only watches. */
  side: Side | null
  names: Record<Side, string>
  /** Why the player cannot move now. Empty: it is their turn. */
  waiting?: string
  onMove?: (move: Move) => void
  /** Stands in place of the moves: the start form, the result, … */
  aside?: ReactNode
  /** What the line under the map says before the first round. */
  intro: string
  tools?: ReactNode
}

export function Board({ rounds, battle, side, names, waiting = '', onMove, aside, intro, tools }: Props) {
  const narrow = usePhone()
  const map = useRef<SVGSVGElement>(null)
  const phase = useNewest(rounds, map)
  const [place, setPlace] = useState<Machine | null>('web')
  const last = rounds.at(-1) ?? null
  const state = phase === 'travel' && last ? last.before : battle
  const story = last && phase !== 'travel' ? tell(last) : null
  const round = Math.min(ROUNDS, state.round)
  const playing = side !== null && onMove !== undefined && aside === undefined
  return (
    <section className="panel battle-board">
      <header className="battle-top">
        <div className="battle-rounds"><span>Round <b>{battle.winner ? rounds.length : round}</b> of {ROUNDS}</span><div aria-hidden="true">{Array.from({ length: ROUNDS }, (_, i) => <i key={i} className={i < rounds.length - (phase === 'travel' ? 1 : 0) ? 'over' : ''} />)}</div></div>
        <div className="battle-data"><span>Stolen <b>{state.stolen}</b> of {GOAL} GB</span><div role="meter" aria-label="Stolen data" aria-valuemin={0} aria-valuemax={GOAL} aria-valuenow={state.stolen}><i style={{ width: `${state.stolen / GOAL * 100}%` }} /></div></div>
        <div className="battle-who"><span className="red">Red <b>{names.red}</b></span><span className="blue">Blue <b>{names.blue}</b></span></div>
        {tools}
      </header>
      <div className="battle-main">
        <BattleMap ref={map} state={state} moving={phase === 'still' ? null : last} narrow={narrow} selected={playing ? place : null} onSelect={playing ? setPlace : null} />
        <div className="battle-side">
          {playing ? <MovePicker side={side} state={state} place={place} onPlace={setPlace} waiting={phase === 'travel' ? '…' : waiting} onMove={onMove} /> : aside}
        </div>
      </div>
      <div className="battle-story" aria-live="polite">
        {story && last ? <div key={last.round}>
          <p className="red">{story.red}</p><p className="blue">{story.blue}</p>
          <p className="lesson"><Lightbulb size={16} aria-hidden="true" /><span>{story.lesson} <Reference outcome={last} /></span></p>
        </div> : <p>{last ? '' : intro}</p>}
      </div>
    </section>
  )
}

/** What the page shows before a match: the network as it is at the start. */
export const emptyBoard = { rounds: [] as Outcome[], battle: newBattle() }
