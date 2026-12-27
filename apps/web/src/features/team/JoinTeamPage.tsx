import { Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { SignInFirst } from '@/features/auth/AccountNotice'
import { useAuth } from '@/features/auth/AuthProvider'
import { findLab } from '@/features/labs/catalog/labs'
import { dial, saveRoom } from './connect'
import { ask, BATTLE_ROOM, TeamError, type RoomView, type Wire } from './session'

interface Preview { lab: string; host: string; own: boolean }

/** Where a room leads to: a lab, or a match of Red vs Blue. */
function placeOf(id: string) {
  if (id === BATTLE_ROOM) return { path: '/battle', title: 'Red vs Blue', subtitle: 'One of you attacks, the other one defends.', note: 'You will see each other’s username, and you can chat and call.', join: 'Join the match' }
  const lab = findLab(id)
  return lab && { path: `/practice/${lab.slug}`, title: lab.title, subtitle: lab.subtitle, note: 'You will work on the same lab and see each other’s username. Finished tasks count for both of you.', join: 'Join the lab' }
}

/** Where an invite link leads: shows who invites you to which lab, and lets you in. */
export function JoinTeamPage() {
  const { user, token } = useAuth()
  const invite = useLocation().hash.slice(1)
  const navigate = useNavigate()
  const wire = useRef<Wire | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const complete = /^[\w-]{32}$/.test(invite)
  const show = (error: unknown) => setProblem(error instanceof TeamError ? error.message : 'Something went wrong. Please try again.')

  useEffect(() => { document.title = 'Team invite · Vacuum in the Void' }, [])
  useEffect(() => {
    if (!token || !complete) return
    let over = false
    setPreview(null); setProblem('')
    dial(token).then(async open => {
      if (over) { open.disconnect(); return }
      wire.current = open
      const found = await ask<Preview>(open, 'room:peek', { invite })
      if (!over) setPreview(found)
    }).catch((error: unknown) => { if (!over) show(error) })
    return () => { over = true; wire.current?.disconnect(); wire.current = null }
  }, [token, invite, complete])

  async function join() {
    if (!wire.current || !user || busy) return
    setBusy(true); setProblem('')
    try {
      const view = await ask<RoomView>(wire.current, 'room:join', { invite })
      saveRoom({ room: view.room, lab: view.lab, user: user.user_id })
      void navigate(placeOf(view.lab)?.path ?? '/practice', { replace: true })
    } catch (error) { show(error); setBusy(false) }
  }

  const place = preview && placeOf(preview.lab)
  return (
    <main className="page">
      <header className="page-heading"><div><h1>Team invite</h1><p>Two people, one room.</p></div></header>
      {!user ? <SignInFirst><h2>Someone invited you</h2><p>Sign in or create an account to see the invite. This link works for a short time.</p></SignInFirst>
        : <section className="panel account-notice">
          <Users size={30} aria-hidden="true" />
          {!complete ? <><h2>This link is not complete</h2><p>Copy the whole link that your teammate sent you.</p></>
            : problem ? <><h2>That did not work</h2><p role="alert">{problem}</p></>
              : preview && place ? <><h2>{preview.own ? 'This is your own room' : `${preview.host} invites you`}</h2><p><b>{place.title}</b><br />{place.subtitle}</p><p>{place.note}</p></>
                : <p role="status">Looking for the room…</p>}
          <div>{preview && place && !problem && <button type="button" className="button primary" disabled={busy} onClick={() => void join()}>{busy ? 'Joining…' : preview.own ? 'Back to the room' : place.join}</button>}<Link className="button secondary" to="/practice">All labs</Link></div>
        </section>}
    </main>
  )
}
