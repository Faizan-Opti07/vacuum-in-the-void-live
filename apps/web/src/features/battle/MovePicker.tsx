import { Bug, DatabaseBackup, DoorOpen, Download, Eye, Fingerprint, Hourglass, KeyRound, Mail, Megaphone, RotateCcw, ScanSearch, Unplug, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { machines, movesOf, sameMove, targetOf, wayTo, type Battle, type Machine, type Move, type Side } from './rules'
import { describe, placeNames, reference } from './words'

const icons: Record<Move['type'], LucideIcon> = {
  exploit: Bug, login: KeyRound, phish: Mail, dump: KeyRound, hide: DoorOpen, prepare: ScanSearch,
  patch: Download, mfa: Fingerprint, restore: DatabaseBackup, watch: Eye, cut: Unplug, warn: Megaphone, reset: RotateCcw, wait: Hourglass,
}
/** A fake email belongs to the staff PC. */
const placeOf = (move: Move): Machine | null => move.type === 'phish' ? targetOf(move) : 'at' in move ? move.at : null

/** What is known about a machine, in words. */
function stateOf(state: Battle, at: Machine, side: Side) {
  const inside = state.held[at] === 2 ? 'Red is in and has a back door' : state.held[at] ? 'Red is in' : side === 'red' && !wayTo(state, at) && at !== 'pc' ? 'You cannot reach it yet' : 'Red is not in'
  return [inside, state.patched.includes(at) ? 'updates installed' : 'updates missing', state.mfa.includes(at) ? 'second factor needed' : 'a password is enough'].join(' · ')
}
/** Why Red can do nothing on a machine. */
function whyNot(state: Battle, at: Machine) {
  if (state.held[at]) return 'You have everything you need here. Go on to the next machine.'
  if (at === 'pc' && !wayTo(state, at)) return `The staff are warned up to round ${state.warnedUntil}. Until then nobody opens a fake email.`
  if (!wayTo(state, at)) return `First take a machine that is connected to the ${placeNames[at].toLowerCase()}.`
  return 'All updates are installed here. Search for an unknown flaw, or find a password.'
}

interface Props {
  side: Side
  state: Battle
  place: Machine | null
  onPlace: (place: Machine | null) => void
  /** What the button says while the other side is still choosing. Empty: the player can choose. */
  waiting: string
  onMove: (move: Move) => void
}

/** The moves of one machine or of the whole company. One is chosen, then confirmed. */
export function MovePicker({ side, state, place, onPlace, waiting, onMove }: Props) {
  const [chosen, setChosen] = useState<Move | null>(null)
  useEffect(() => { setChosen(null) }, [state.round])
  const moves = movesOf(state, side)
  const here = moves.filter(move => placeOf(move) === place)
  const ready = chosen && moves.some(move => sameMove(move, chosen)) ? chosen : null
  return (
    <div className={`battle-picker ${side}`}>
      <h2>{side === 'red' ? 'Your attack' : 'Your defence'}</h2>
      <div className="battle-places" role="group" aria-label="Where">
        {[...machines, null].map(at => <button type="button" key={at ?? 'all'} aria-pressed={place === at} className={at && state.held[at] ? 'held' : ''} onClick={() => onPlace(at)}>{at ? placeNames[at] : 'General'}</button>)}
      </div>
      {place && <p className="battle-known">{stateOf(state, place, side)}</p>}
      <div className="battle-moves">
        {here.map(move => {
          const Icon = icons[move.type]
          const { title, text } = describe(move, state)
          const on = ready !== null && sameMove(move, ready)
          return (
            <button type="button" key={JSON.stringify(move)} aria-pressed={on} disabled={waiting !== ''} onClick={() => setChosen(move)} onDoubleClick={() => onMove(move)}>
              <Icon size={18} aria-hidden="true" /><span><b>{title}</b><small>{text}</small></span><code>{reference(move)}</code>
            </button>
          )
        })}
        {here.length === 0 && place && <p>{whyNot(state, place)}</p>}
      </div>
      <button type="button" className="button primary full battle-confirm" disabled={!ready || waiting !== ''} onClick={() => ready && onMove(ready)}>
        {waiting || (ready ? 'Confirm this move' : 'Choose a move')}
      </button>
    </div>
  )
}
