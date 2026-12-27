import { Camera, CameraOff, Check, ChevronUp, Flag, Hand, LogOut, Mic, MicOff, MonitorUp, MonitorX, Power, Radio, UserX, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { DataNotice, SignInFirst } from '@/features/auth/AccountNotice'
import { useAuth } from '@/features/auth/AuthProvider'
import { dial } from '@/features/team/connect'
import { TeamError } from '@/features/team/session'
import { canEnter, initials, job, when, type LiveSession } from './experts'
import { useSessions } from './useSessions'
import { openMic, Stage, type Reason, type StageState, type StageView } from './stage'
import './experts.css'
import { usePlayer } from '@/shared/usePlayer'
import './stage.css'

/** Before the room: who, what, and one click to go in. The click also allows the browser to play sound. */
export function StagePage() {
  const { sessionId = '' } = useParams()
  const { user, token } = useAuth()
  const [sessions, reload] = useSessions()
  const [stage, setStage] = useState<Stage | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const here = useRef(true)
  const session = sessions.state === 'ready' ? sessions.data.find(item => item.id === sessionId) : undefined
  const own = session !== undefined && session.expert.id === user?.user_id

  useEffect(() => { document.title = 'Live session · Vacuum in the Void' }, [])
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])
  useEffect(() => () => stage?.close(), [stage])

  async function enter() {
    if (!token || !user || busy) return
    setBusy(true); setProblem('')
    let mic: MediaStreamTrack | null = null
    let made: Stage | null = null
    try {
      if (own) mic = await openMic() // first, so nobody is live without a voice
      made = new Stage(await dial(token), sessionId, user.user_id, mic)
      await made.enter()
      if (here.current) setStage(made); else made.close()
    } catch (error) {
      made?.close(); mic?.stop()
      setProblem(error instanceof TeamError ? error.message : 'Something went wrong. Please try again.')
    }
    setBusy(false)
  }

  if (stage && user) return <Room stage={stage} me={user.user_id} plan={session} />
  return (
    <main className="page expert-desk">
      <header className="page-heading"><div><h1>Live session</h1><p>Constellation</p></div><Link className="button secondary" to="/experts">All sessions</Link></header>
      {!user ? <SignInFirst><h2>Meet a verified expert</h2><p>Sign in or create an account to take a seat in this session.</p></SignInFirst>
        : sessions.state !== 'ready' ? <DataNotice data={sessions} what="live sessions" reload={reload} />
          : !session ? <section className="panel account-notice"><h2>This session is not open</h2><p>It is over, or the expert cancelled it.</p><div><Link className="button primary" to="/experts">See other sessions</Link></div></section>
            : <section className="panel stage-lobby">
              <span className="expert-star" aria-hidden="true">{initials(session.expert.full_name)}</span>
              <div>
                <h2>{session.title}</h2>
                <p>{session.expert.full_name} · {job(session.expert)}</p>
                <p>{session.status === 'live' ? 'Live now' : when(session.starts_at)} · {session.minutes} minutes</p>
                {session.about && <p>{session.about}</p>}
                <ul>{own ? <>
                  <li>Your microphone is on from the start. Camera and screen stay off until you turn them on.</li>
                  <li>Learners are silent. You decide who speaks, and you can take somebody out.</li>
                  <li>Before you share your screen, close everything that is private or belongs to your employer.</li>
                </> : <>
                  <li>You listen and send questions. To speak, raise your hand; your microphone stays off until you turn it on.</li>
                  <li>Others in the session see your username{user.show_on_leaderboard ? ' and your XP' : ''}. The website does not record the session.</li>
                </>}</ul>
                {problem && <p className="expert-problem" role="alert">{problem}</p>}
                {canEnter(session) ? <button type="button" className="button primary" disabled={busy} onClick={() => void enter()}><Radio size={16} />{busy ? 'Connecting…' : own ? 'Go live' : 'Enter'}</button>
                  : <p role="status">The door opens 15 minutes before the start.</p>}
              </div>
            </section>}
    </main>
  )
}

const goodbye: Record<Reason, [string, string]> = {
  ended: ['The session is over', 'Thank you for being here.'],
  time: ['The session is over', 'The time was up.'],
  removed: ['You are no longer in this session', 'The expert took you out.'],
  'other-tab': ['Open in another tab', 'You joined a session in another tab or on another device.'],
  left: ['You left the session', 'You can come back while it is still running.'],
  'signed-out': ['The connection was closed', 'Sign in again to come back.'],
}

function Room({ stage, me, plan }: { stage: Stage; me: string; plan?: LiveSession }) {
  const state = useSyncExternalStore(stage.subscribe, stage.snapshot)
  const { view } = state
  if (state.status === 'closed') {
    const [title, text] = goodbye[state.reason || 'left']
    return <main className="page expert-desk"><section className="panel account-notice" role="status"><h1>{title}</h1><p>{text}</p><div><Link className="button primary" to="/experts">Back to Constellation</Link></div></section></main>
  }
  if (!view) return (
    <main className="page expert-desk"><section className="panel account-notice stage-wait" role="status"><i aria-hidden="true" />
      <h1>{state.status === 'offline' ? 'Connecting again…' : 'You are early'}</h1><p>{plan ? `${plan.expert.full_name} has not started yet. ` : ''}This page opens by itself when the session begins.</p>
      <div><button type="button" className="button secondary" onClick={() => stage.close()}>Leave</button></div></section></main>
  )
  const expert = view.host.id === me
  return (
    <main className="page stage-page">
      <header className="stage-head"><div><h1>{view.title}</h1><p>{view.host.name}</p></div><TimeLeft view={view} /></header>
      <div className="stage-columns">
        <div>
          {expert ? <OwnPicture stage={stage} state={state} /> : <ExpertPicture stage={stage} state={state} view={view} />}
          {(state.problem || state.status === 'offline') && <p className="expert-problem" role="alert">{state.status === 'offline' ? 'The connection was lost. Trying again…' : state.problem}</p>}
          {expert ? <ExpertControls stage={stage} state={state} /> : <LearnerControls stage={stage} state={state} view={view} me={me} />}
          <People stage={stage} view={view} me={me} expert={expert} />
        </div>
        <Questions stage={stage} view={view} me={me} expert={expert} />
      </div>
    </main>
  )
}

function TimeLeft({ view }: { view: StageView }) {
  const [ahead, setAhead] = useState(0) // how far the server's clock is ahead of this one
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { setAhead(view.now - Date.now()) }, [view.now])
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 10000); return () => window.clearInterval(timer) }, [])
  const left = Math.ceil((view.ends - now - ahead) / 60000)
  return <p className="stage-live"><i aria-hidden="true" />Live<span>{left > 0 ? `${left} min left` : 'Over time'}</span></p>
}

function Media({ stream, kind, muted, hidden, label }: { stream: MediaStream | null; kind: 'video' | 'audio'; muted?: boolean; hidden?: boolean; label?: string }) {
  const ref = usePlayer<HTMLVideoElement & HTMLAudioElement>(stream)
  return kind === 'audio' ? <audio ref={ref} autoPlay /> : <video ref={ref} autoPlay playsInline muted={muted} hidden={hidden} aria-label={label} />
}

function OwnPicture({ stage, state }: { stage: Stage; state: StageState }) {
  const { camera, screen } = state.media
  return (
    <div className={`stage-picture ${camera ? 'mirror' : ''}`}>
      {camera || screen ? <Media stream={stage.picture} kind="video" muted label={screen ? 'Your screen' : 'Your camera'} /> : <p><b>Camera off</b>Learners hear you and see your initials.</p>}
      {[...stage.heard].map(([id, stream]) => state.view?.people.some(person => person.id === id && person.speaks) && <Media key={stream.id} stream={stream} kind="audio" />)}
    </div>
  )
}

function ExpertPicture({ stage, state, view }: { stage: Stage; state: StageState; view: StageView }) {
  const { media, online, name } = view.host
  const seen = (media.camera || media.screen) && online && state.line === 'connected'
  const speaker = view.people.find(person => person.speaks)
  return (
    <div className="stage-picture">
      <Media stream={stage.main} kind="video" muted hidden={!seen} label={media.screen ? `Screen of ${name}` : `Camera of ${name}`} />
      <Media stream={stage.speech} kind="audio" />
      <Media stream={stage.voices} kind="audio" />
      {!seen && <div className={online && media.mic && state.line === 'connected' ? 'talking' : ''}><span className="expert-star" aria-hidden="true">{initials(name)}</span></div>}
      <span className="stage-note" role="status">{!online ? `${name} lost the connection and has a few minutes to come back`
        : state.line === 'connecting' ? 'Connecting the sound…'
          : state.line === 'failed' ? 'The sound could not be connected. Calls between different networks may need a relay server.'
            : speaker ? <><Volume2 size={14} aria-hidden="true" />{speaker.name} has the word</> : !media.mic ? <><MicOff size={14} aria-hidden="true" />{name} is muted</> : name}</span>
    </div>
  )
}

function ExpertControls({ stage, state }: { stage: Stage; state: StageState }) {
  const [sure, setSure] = useState(false)
  const { mic, camera, screen } = state.media
  const canShare = typeof navigator.mediaDevices?.getDisplayMedia === 'function'
  return (
    <div className="stage-controls">
      <button type="button" className={`button secondary ${mic ? '' : 'is-off'}`} onClick={() => stage.setMic(!mic)}>{mic ? <Mic size={16} /> : <MicOff size={16} />}{mic ? 'Mute' : 'Unmute'}</button>
      <button type="button" className="button secondary" onClick={() => void stage.show(camera ? null : 'camera')}>{camera ? <CameraOff size={16} /> : <Camera size={16} />}{camera ? 'Camera off' : 'Camera on'}</button>
      {canShare && <button type="button" className="button secondary" onClick={() => void stage.show(screen ? null : 'screen')}>{screen ? <MonitorX size={16} /> : <MonitorUp size={16} />}{screen ? 'Stop sharing' : 'Share screen'}</button>}
      {sure ? <span className="desk-sure" role="alert">End it for everybody?<button type="button" className="button danger-soft" onClick={() => void stage.act('stage:end')}>Yes, end it</button><button type="button" className="button secondary" onClick={() => setSure(false)}>No</button></span>
        : <button type="button" className="button danger-soft" onClick={() => setSure(true)}><Power size={16} />End session</button>}
    </div>
  )
}

function LearnerControls({ stage, state, view, me }: { stage: Stage; state: StageState; view: StageView; me: string }) {
  const own = view.people.find(person => person.id === me)
  const raised = own?.hand !== null && own !== undefined
  return (
    <div className="stage-controls">
      {own?.speaks ? <>
        <p className="stage-word" role="status">{state.speaking ? 'Everybody hears you.' : 'You have the word.'}</p>
        {!state.speaking && <button type="button" className="button primary" onClick={() => void stage.speak()}><Mic size={16} />Turn on microphone</button>}
        <button type="button" className="button secondary" onClick={() => { stage.mute(); void stage.act('stage:hand', { up: false }) }}><MicOff size={16} />I am done</button>
      </> : <button type="button" className={`button ${raised ? 'secondary' : 'primary'}`} aria-pressed={raised} onClick={() => void stage.act('stage:hand', { up: !raised })}><Hand size={16} />{raised ? 'Put hand down' : 'Raise hand to speak'}</button>}
      <Report stage={stage} user={view.host.id} name={view.host.name} />
      <button type="button" className="button danger-soft" onClick={() => stage.close()}><LogOut size={16} />Leave</button>
    </div>
  )
}

function People({ stage, view, me, expert }: { stage: Stage; view: StageView; me: string; expert: boolean }) {
  // Raised hands first, in the order they went up
  const people = [...view.people].sort((a, b) => (a.hand ?? Infinity) - (b.hand ?? Infinity) || a.name.localeCompare(b.name))
  return (
    <section className="panel stage-people" aria-labelledby="people-title">
      <h2 id="people-title">Learners <span>{people.length}</span></h2>
      {people.length === 0 && <p>Nobody is here yet.</p>}
      <ul>{people.map(person => (
        <li key={person.id} className={person.speaks ? 'speaks' : person.hand !== null ? 'hand' : ''}>
          <span><b>{person.name}{person.id === me && ' (you)'}</b>{person.xp !== null && <small>{person.xp.toLocaleString()} XP</small>}{person.speaks ? <em><Volume2 size={14} aria-hidden="true" />has the word</em> : person.hand !== null && <em><Hand size={14} aria-hidden="true" />hand up</em>}</span>
          {person.id !== me && <div>
            {expert && person.hand !== null && <button type="button" className={`button compact ${person.speaks ? 'secondary' : 'primary'}`} onClick={() => void stage.act('stage:speak', { user: person.id, on: !person.speaks })}>{person.speaks ? 'Take word back' : 'Let speak'}</button>}
            {expert && <button type="button" className="button danger-soft compact" aria-label={`Take ${person.name} out`} title="Take out of the session" onClick={() => void stage.act('stage:remove', { user: person.id })}><UserX size={15} /></button>}
            <Report stage={stage} user={person.id} name={person.name} small />
          </div>}
        </li>
      ))}</ul>
    </section>
  )
}

const reasons = { rude: 'Rude or hurtful', spam: 'Spam or advertising', unsafe: 'Unsafe or illegal', other: 'Something else' }
function Report({ stage, user, name, small }: { stage: Stage; user: string; name: string; small?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [reason, setReason] = useState<keyof typeof reasons>('rude')
  const [block, setBlock] = useState(true)
  const [sent, setSent] = useState(false)
  async function send(event: FormEvent) { event.preventDefault(); if (await stage.act('stage:report', { user, reason, block })) { setSent(true); dialog.current?.close() } }
  return (
    <>
      <button type="button" className={`button secondary ${small ? 'compact' : ''}`} disabled={sent} aria-label={`Report ${name}`} title={sent ? 'Reported' : 'Report'} onClick={() => dialog.current?.showModal()}><Flag size={15} />{!small && (sent ? 'Reported' : 'Report')}</button>
      <dialog ref={dialog} className="stage-report" aria-label={`Report ${name}`}>
        <form onSubmit={event => void send(event)}>
          <h2>Report {name}</h2><p>An admin sees your report and the latest questions of this session.</p>
          {Object.entries(reasons).map(([id, text]) => <label key={id}><input type="radio" name={`reason-${user}`} checked={reason === id} onChange={() => setReason(id as keyof typeof reasons)} />{text}</label>)}
          <label><input type="checkbox" checked={block} onChange={event => setBlock(event.target.checked)} />Also block this person</label>
          <div className="desk-actions"><button type="submit" className="button primary">Send report</button><button type="button" className="button secondary" onClick={() => dialog.current?.close()}>Cancel</button></div>
        </form>
      </dialog>
    </>
  )
}

function Questions({ stage, view, me, expert }: { stage: Stage; view: StageView; me: string; expert: boolean }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const questions = [...view.questions].sort((a, b) => Number(a.answered) - Number(b.answered) || b.votes - a.votes || a.at - b.at)
  async function send(event: FormEvent) {
    event.preventDefault()
    if (busy || text.trim().length < 5) return
    setBusy(true)
    if (await stage.act('stage:ask', { text: text.trim() })) setText('')
    setBusy(false)
  }
  return (
    <section className="panel stage-questions" aria-labelledby="questions-title">
      <h2 id="questions-title">Questions</h2>
      {!expert && <form onSubmit={event => void send(event)}><label htmlFor="stage-question">Ask about the job, the skills or the industry</label><textarea id="stage-question" rows={2} maxLength={300} value={text} onChange={event => setText(event.target.value)} /><button type="submit" className="button primary compact" disabled={busy || text.trim().length < 5}>Send question</button></form>}
      {questions.length === 0 && <p>{expert ? 'Questions of learners appear here, the most wanted first.' : 'No questions yet. Yours can be the first.'}</p>}
      <ul>{questions.map(item => (
        <li key={item.id} className={item.answered ? 'answered' : ''}>
          {expert ? <span className="votes">{item.votes}</span> : <button type="button" className="votes" aria-pressed={item.voted} disabled={item.by === me || item.answered} aria-label={`I want to know this too. ${item.votes} votes`} onClick={() => void stage.act('stage:vote', { question: item.id, on: !item.voted })}><ChevronUp size={15} aria-hidden="true" />{item.votes}</button>}
          <div><p>{item.text}</p><small>{item.name}{item.answered && ' · answered'}</small></div>
          {expert && <button type="button" className="button secondary compact" aria-label={item.answered ? 'Open again' : 'Mark as answered'} title={item.answered ? 'Open again' : 'Mark as answered'} onClick={() => void stage.act('stage:answered', { question: item.id, on: !item.answered })}><Check size={15} /></button>}
        </li>
      ))}</ul>
    </section>
  )
}
