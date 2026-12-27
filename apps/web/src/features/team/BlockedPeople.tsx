import { useAuth } from '@/features/auth/AuthProvider'
import { api } from '@/shared/api'
import { useServerAction, useServerData } from '@/shared/useServerData'

/** On the account page. Shown only when somebody is blocked. */
export function BlockedPeople() {
  const { token } = useAuth()
  const [people, reload] = useServerData<Array<{ user_id: string; username: string }>>('/blocks', token)
  const { busy, error, run } = useServerAction()
  if (people.state !== 'ready' || !people.data.length) return null
  return (
    <section className="panel account-section">
      <div><h2>Blocked people</h2><p>You cannot be in a team room with them.</p>{error && <p className="account-error" role="alert">{error}</p>}</div>
      <div className="account-choices">{people.data.map(person => (
        <button type="button" className="button secondary" key={person.user_id} disabled={busy !== null} onClick={() => run(person.user_id, async () => { await api(`/blocks/${person.user_id}`, { method: 'DELETE', token: token ?? undefined }); reload() })}>Unblock {person.username}</button>
      ))}</div>
    </section>
  )
}
