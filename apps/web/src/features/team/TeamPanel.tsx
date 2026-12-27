import { Check, Copy, Crown, Flag, LogOut, RefreshCw, SendHorizontal, UserMinus, UserPlus, Users } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { inviteLink } from './connect'
import type { Invite, Member, TeamSession, TeamState } from './session'
import { TeamCall } from './TeamCall'
import { useTeam } from './TeamProvider'
import './team.css'

interface Texts { title: string; text: string; button: string }
const forLabs: Texts = { title: 'Work together', text: 'Invite one person into this lab. You work on it together, chat and call each other.', button: 'Invite a teammate' }

/** The box beside a lab: invite a teammate, see each other, chat and call. */
export function TeamPanel({ tasks, texts = forLabs }: { tasks: string[]; texts?: Texts }) {
  const { user } = useAuth()
  const { session, state, busy, notice, open } = useTeam()
  const { pathname } = useLocation()
  if (session && state) return <Room session={session} state={state} tasks={tasks} />
  return (
    <section className="team-card panel" aria-label="Team room">
      <header><div><Users size={19} /><h2>{texts.title}</h2></div></header>
      <div className="team-alone">
        <p>{texts.text}</p>
        {notice && <p className="team-problem" role="alert">{notice}</p>}
        {user ? <button type="button" className="button secondary full" disabled={busy} onClick={() => void open()}><UserPlus size={15} />{busy ? 'Opening…' : texts.button}</button>
          : <Link className="button secondary full" to="/login" state={{ from: pathname }}>Sign in to invite someone</Link>}
      </div>
    </section>
  )
}

function Room({ session, state, tasks }: { session: TeamSession; state: TeamState; tasks: string[] }) {
  const { leave } = useTeam()
  const { members, host, status } = state
  const mate = members.find(item => item.id !== session.me) ?? null
  const isHost = host === session.me
  return (
    <section className="team-card panel" aria-label="Team room">
      <header><div><Users size={19} /><h2>Team room</h2></div><span className={`machine-state ${status === 'online' ? 'running' : 'starting'}`}>{status === 'online' ? 'live' : 'reconnecting'}</span></header>
      <ul className="team-members">
        {members.map(item => (
          <li key={item.id}>
            <i className={item.online ? 'online' : ''} /><div><b>{item.name}{item.id === session.me && ' (you)'}{item.id === host && <Crown size={12} aria-label="Host" />}</b>
              {item.id !== session.me && <small>{!item.online ? 'Lost connection' : state.at[item.id] ? `Looking at: ${tasks[state.at[item.id].task] ?? 'the lab'}` : 'In the room'}</small>}</div>
          </li>
        ))}
      </ul>
      {!mate && isHost && <InviteBox session={session} invite={state.invite} />}
      <TeamCall session={session} mate={mate} online={mate?.online ?? false} />
      <Chat session={session} state={state} />
      {state.problem && <p className="team-problem" role="alert">{state.problem}</p>}
      <footer>
        {mate && <SafetyMenu session={session} mate={mate} isHost={isHost} />}
        <button type="button" className="team-quiet" onClick={() => void leave()}><LogOut size={13} />Leave room</button>
      </footer>
    </section>
  )
}

function InviteBox({ session, invite }: { session: TeamSession; invite: Invite | null }) {
  const [copied, setCopied] = useState('')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 15000); return () => window.clearInterval(timer) }, [])
  const minutes = invite ? Math.ceil((invite.expires - now) / 60000) : 0
  if (!invite || minutes <= 0) return <div className="team-invite"><p>{invite ? 'The invite has expired.' : 'Nobody else is here.'}</p><button type="button" className="button secondary full" onClick={() => void session.newInvite()}><RefreshCw size={14} />Make a new invite</button></div>
  const link = inviteLink(invite.code)
  // The clipboard is only available on https and localhost; the link can always be selected by hand.
  const copy = () => { void navigator.clipboard?.writeText(link).then(() => setCopied(link)).catch(() => undefined) }
  return (
    <div className="team-invite">
      <label htmlFor="team-link">Send this link to your teammate</label>
      <div><input id="team-link" readOnly value={link} onFocus={event => event.target.select()} /><button type="button" className="button primary" onClick={copy}>{copied === link ? <Check size={14} /> : <Copy size={14} />}{copied === link ? 'Copied' : 'Copy'}</button></div>
      <small>Works once, for one person, for {minutes} more {minutes === 1 ? 'minute' : 'minutes'}.</small>
    </div>
  )
}

function Chat({ session, state }: { session: TeamSession; state: TeamState }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }) }, [state.chat])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim() || sending) return
    setSending(true)
    if (await session.say(text.trim())) setText('')
    setSending(false)
  }
  return (
    <div className="team-chat">
      <div className="team-log" ref={log} role="log" aria-label="Chat" tabIndex={0}>
        {state.chat.length === 0 && <p>Messages are deleted when the room closes.</p>}
        {state.chat.map((item, i) => (
          <div key={item.id} className={item.by === session.me ? 'mine' : ''}>
            {item.by !== session.me && state.chat[i - 1]?.by !== item.by && <b>{item.name}</b>}
            <span title={new Date(item.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}>{item.text}</span>
          </div>
        ))}
      </div>
      <form onSubmit={submit}>
        <label className="visually-hidden" htmlFor="team-message">Message</label>
        <input id="team-message" value={text} maxLength={1000} placeholder="Write a message" autoComplete="off" onChange={event => setText(event.target.value)} />
        <button type="submit" aria-label="Send" disabled={!text.trim() || sending || state.status !== 'online'}><SendHorizontal size={15} /></button>
      </form>
    </div>
  )
}

const reasons = [['rude', 'Rude or threatening'], ['spam', 'Spam or advertising'], ['unsafe', 'Asks for passwords or personal data'], ['other', 'Something else']] as const

function SafetyMenu({ session, mate, isHost }: { session: TeamSession; mate: Member; isHost: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [reason, setReason] = useState<string>('rude')
  const [block, setBlock] = useState(true)
  async function report(event: FormEvent) {
    event.preventDefault()
    dialog.current?.close()
    await session.report(mate.id, reason, block)
  }
  return (
    <>
      {isHost && <button type="button" className="team-quiet" onClick={() => { if (window.confirm(`Take ${mate.name} out of the room?`)) void session.remove(mate.id) }}><UserMinus size={13} />Remove</button>}
      <button type="button" className="team-quiet" onClick={() => dialog.current?.showModal()}><Flag size={13} />Report</button>
      <dialog ref={dialog} className="team-dialog" aria-labelledby="team-report-title">
        <form onSubmit={report}>
          <h2 id="team-report-title">Report {mate.name}</h2>
          <fieldset><legend>What happened?</legend>{reasons.map(([id, text]) => <label key={id}><input type="radio" name="reason" checked={reason === id} onChange={() => setReason(id)} />{text}</label>)}</fieldset>
          <label><input type="checkbox" checked={block} onChange={event => setBlock(event.target.checked)} />Also block {mate.name}. You cannot meet in a room again, and this room ends for one of you.</label>
          <p>An admin of this website gets your report with the last 30 chat messages. Calls are never recorded.</p>
          <div><button type="button" className="button secondary" onClick={() => dialog.current?.close()}>Cancel</button><button type="submit" className="button primary">Send report</button></div>
        </form>
      </dialog>
    </>
  )
}
