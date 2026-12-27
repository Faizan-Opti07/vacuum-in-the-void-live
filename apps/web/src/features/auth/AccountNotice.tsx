import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { ServerData } from '@/shared/useServerData'
import { useAuth } from './AuthProvider'
import './accountNotice.css'

/** Shown instead of a page that needs an account. */
export function SignInFirst({ children }: { children: ReactNode }) {
  const { pathname, hash } = useLocation()
  const from = pathname + hash
  return (
    <section className="panel account-notice">
      {children}
      <div><Link className="button primary" to="/login" state={{ from }}>Sign in</Link><Link className="button secondary" to="/register" state={{ from }}>Create an account</Link></div>
    </section>
  )
}

/** What to show while data is not there: loading, a server without this feature, or an error. */
export function DataNotice({ data, what, reload }: { data: Exclude<ServerData<unknown>, { state: 'ready' }>; what: string; reload: () => void }) {
  const { logout } = useAuth()
  if (data.state === 'loading') return <p className="panel account-notice" role="status">Loading…</p>
  if (data.state === 'unavailable') return <section className="panel account-notice"><h2>Not available on this server</h2><p>The server this website is connected to does not have {what}. Lessons, labs and cases work as usual.</p></section>
  if (data.status === 401) return <section className="panel account-notice"><h2>Your session has ended</h2><p>Sign in again to continue.</p><div><button type="button" className="button primary" onClick={logout}>Sign in again</button></div></section>
  return <section className="panel account-notice" role="alert"><h2>That did not load</h2><p>{data.message}</p><div><button type="button" className="button secondary" onClick={reload}>Try again</button></div></section>
}
