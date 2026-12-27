import { CalendarClock, Radio, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { api } from '@/shared/api'
import { useServerAction } from '@/shared/useServerData'
import { canEnter, job, when, type LiveSession } from './experts'

export function SessionList({ sessions, reload }: { sessions: LiveSession[]; reload: () => void }) {
  const { user, token } = useAuth()
  const { busy, error, run } = useServerAction()
  const seat = (session: LiveSession) => run(session.id, async () => {
    await api(`/experts/sessions/${session.id}/seat`, { method: session.mine ? 'DELETE' : 'PUT', token: token ?? undefined })
    reload()
  })
  return (
    <>
      {error && <p className="expert-problem" role="alert">{error}</p>}
      <ul className="session-list">{sessions.map((session, i) => {
        const live = session.status === 'live'
        const own = session.expert.id === user?.user_id
        const left = session.seats - session.taken
        const open = (session.mine || own || (live && left > 0)) && canEnter(session)
        return (
          <li key={session.id} className={`panel ${live ? 'is-live' : ''}`} style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
            <div>
              <p className="session-when">{live ? <><Radio size={15} aria-hidden="true" />Live now</> : <><CalendarClock size={15} aria-hidden="true" />{when(session.starts_at)}</>}<span>{session.minutes} min</span></p>
              <h3>{session.title}</h3>
              <p className="session-by">{session.expert.full_name}{session.expert.is_sample && <span className="expert-sample">Sample</span>} · {job(session.expert)}</p>
              {session.about && <p className="session-about">{session.about}</p>}
            </div>
            <div className="session-act">
              <span><Users size={14} aria-hidden="true" />{left > 0 ? `${left} of ${session.seats} seats free` : 'All seats taken'}</span>
              {!user ? <Link className="button secondary" to="/login" state={{ from: '/experts' }}>Sign in to join</Link>
                : open ? <Link className="button primary" to={`/experts/live/${session.id}`}>{own ? live ? 'Back to your session' : 'Start session' : 'Enter'}</Link>
                  : own ? <Link className="button secondary" to="/experts/desk">Manage</Link>
                    : <button type="button" className={`button ${session.mine ? 'secondary' : 'primary'}`} disabled={busy !== null || (!session.mine && left < 1)} onClick={() => void seat(session)}>{busy === session.id ? 'Saving…' : session.mine ? 'Give seat back' : 'Save a seat'}</button>}
              {session.mine && !live && <small>Your seat is saved</small>}
            </div>
          </li>
        )
      })}</ul>
    </>
  )
}
