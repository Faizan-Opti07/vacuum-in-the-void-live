import { Play } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/features/auth/AuthProvider'
import { BATTLE_ROOM } from '@/features/team/session'
import { TeamPanel } from '@/features/team/TeamPanel'
import { TeamProvider, useTeam } from '@/features/team/TeamProvider'
import { Board, emptyBoard } from './Board'
import type { Level } from './computer'
import { DuelRoom } from './DuelRoom'
import { loadHistory, type History, type SavedMatch } from './matches'
import { Replay } from './Result'
import { giveUp, GOAL, otherSide, replay, ROUNDS, VALUE, type Battle, type Outcome, type Side } from './rules'
import { SideButtons } from './SideButtons'
import { keepSolo, levelNames, newSolo, savedSolo, Solo, type SoloMatch } from './Solo'
import './battle.css'

export function BattlePage() {
  return <TeamProvider lab={BATTLE_ROOM}><Battlefield /></TeamProvider>
}

interface Watching { rounds: Outcome[]; end: Battle; names: Record<Side, string> }

function Battlefield() {
  const { session, state } = useTeam()
  const { token } = useAuth()
  const [solo, setSolo] = useState(savedSolo)
  const [watching, setWatching] = useState<Watching | null>(null)
  const [history, setHistory] = useState<History | null>(null)
  const change = useCallback((match: SoloMatch | null) => { keepSolo(match); setSolo(match) }, [])

  const saved = state?.saved ?? 0
  const reload = useCallback(() => {
    if (!token) { setHistory(null); return }
    // A server without this feature has no list; the game works all the same.
    void loadHistory(token).then(setHistory).catch(() => undefined)
  }, [token])
  useEffect(reload, [reload, saved])

  const mate = state?.members.find(member => member.id !== session?.me) ?? null
  function watchSaved({ moves, reason, winner, side, opponent }: SavedMatch) {
    const rounds = replay(moves)
    const last = rounds.at(-1)?.after
    if (!last) return
    const other = opponent ?? 'Computer'
    setWatching({ rounds, end: reason === 'gave-up' ? giveUp(last, otherSide(winner)) : last, names: { red: other, blue: other, [side]: 'You' } })
    window.scrollTo(0, 0)
  }

  return (
    <main className="page battle-page">
      <header className="page-heading"><div><h1>Red vs Blue</h1><p>One side attacks a company, the other side defends it. Both move at the same time.</p></div></header>
      {watching ? <Replay {...watching} onClose={() => setWatching(null)} />
        : session && state ? <DuelRoom key={session.room} session={session} state={state} mate={mate} onWatch={(rounds, duel, names) => setWatching({ rounds, end: duel.battle, names })} />
          : solo ? <Solo match={solo} onChange={change} onSaved={reload} onWatch={() => { const rounds = replay(solo.moves); const end = rounds[rounds.length - 1].after; setWatching({ rounds, end: solo.gaveUp ? giveUp(end, solo.side) : end, names: { red: 'Computer', blue: 'Computer', [solo.side]: 'You' } }) }} />
            : <Board {...emptyBoard} side={null} names={{ red: '–', blue: '–' }} intro={`Red wins with ${GOAL} GB of stolen data. Blue wins when ${ROUNDS} rounds are over.`} aside={<StartForm onStart={(side, level) => change(newSolo(side, level))} />} />}
      <div className="battle-lower">
        <div>
          <HowItWorks />
          {history && history.matches.length > 0 && <Matches history={history} onWatch={watchSaved} />}
        </div>
        <TeamPanel tasks={[]} texts={{ title: 'Play against a friend', text: 'Send a link to one person. You play against each other, and you can chat and call.', button: 'Invite a friend' }} />
      </div>
    </main>
  )
}

function StartForm({ onStart }: { onStart: (side: Side, level: Level) => void }) {
  const [side, setSide] = useState<Side>('blue')
  const [level, setLevel] = useState<Level>('easy')
  return (
    <div className="battle-start">
      <h2>Play against the computer</h2>
      <SideButtons chosen={side} onChoose={setSide} />
      <fieldset>
        <legend>Level</legend>
        <div>{(Object.keys(levelNames) as Level[]).map(id => <label key={id} className={level === id ? 'on' : ''}><input type="radio" className="visually-hidden" name="level" checked={level === id} onChange={() => setLevel(id)} />{levelNames[id]}</label>)}</div>
      </fieldset>
      <button type="button" className="button primary full" onClick={() => onStart(side, level)}><Play size={15} />Start</button>
    </div>
  )
}

function HowItWorks() {
  return (
    <section className="panel battle-rules">
      <h2>How it works</h2>
      <ul>
        <li>Each side chooses one move in secret. Then both moves happen at once.</li>
        <li>Every machine that Red holds loses data in every round: the website and the staff PC {VALUE.web}&nbsp;GB, the file server {VALUE.files}&nbsp;GB, the database {VALUE.db}&nbsp;GB.</li>
        <li>Blue’s protection works at once, so it also stops an attack in the same round.</li>
        <li>Red can only go on from the internet or from a machine that Red already holds.</li>
        <li>Watching the logs catches Red on that machine, but not somebody who signs in with a stolen password.</li>
      </ul>
    </section>
  )
}

function Matches({ history, onWatch }: { history: History; onWatch: (match: SavedMatch) => void }) {
  return (
    <section className="panel battle-matches">
      <header><h2>Your matches</h2><span>{history.won} of {history.played} won</span></header>
      <ul>
        {history.matches.map(match => (
          <li key={match.id}>
            <b className={match.winner === match.side ? 'won' : ''}>{match.winner === match.side ? 'Won' : 'Lost'}</b>
            <span><i className={match.side} />{match.side === 'red' ? 'Attack' : 'Defence'} against {match.opponent ?? `the computer (${levelNames[match.level ?? 'easy']})`}<small>{match.rounds} {match.rounds === 1 ? 'round' : 'rounds'} · {match.stolen_gb} GB stolen · {new Date(match.played_at).toLocaleDateString([], { day: 'numeric', month: 'short' })}</small></span>
            <button type="button" className="button secondary compact" onClick={() => onWatch(match)}>Watch</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
