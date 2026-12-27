import { Check, Coins } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DataNotice, SignInFirst } from '@/features/auth/AccountNotice'
import { useAuth } from '@/features/auth/AuthProvider'
import { api } from '@/shared/api'
import { CountUp } from '@/shared/motion/CountUp'
import { useServerAction, useServerData } from '@/shared/useServerData'
import { byLevel, signed, transactionText, type Course, type Wallet } from './wallet'
import './wallet.css'

const day = (iso: string) => new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })

export function WalletPage() {
  const { user, token } = useAuth()
  return (
    <main className="page wallet-page">
      <header className="page-heading"><div><h1>Token wallet</h1><p>Earn tokens with the daily mission and unlock course modules with them.</p></div><Link className="button secondary" to="/mission">Daily mission</Link></header>
      {user && token ? <WalletView token={token} /> : <SignInFirst><h2>Your wallet belongs to your account</h2><p>Sign in to see your tokens and the course catalogue. Lessons and labs are free and need no tokens.</p></SignInFirst>}
    </main>
  )
}

function WalletView({ token }: { token: string }) {
  const [wallet, reloadWallet] = useServerData<Wallet>('/wallet', token)
  const [courses, reloadCourses] = useServerData<Course[]>('/courses', token)
  const { busy, error, run } = useServerAction()
  const [asking, setAsking] = useState<string | null>(null)
  const [last, setLast] = useState<string | null>(null)
  const [done, setDone] = useState('')
  const reload = () => { reloadWallet(); reloadCourses() }

  if (wallet.state !== 'ready') return <DataNotice data={wallet} what="a token wallet" reload={reload} />
  if (courses.state !== 'ready') return <DataNotice data={courses} what="a course catalogue" reload={reload} />
  const { token_balance: balance, lifetime_xp: xp, unlocked_tier: tier, transactions } = wallet.data

  function unlock(course: Course) {
    setDone(''); setLast(course.module_id)
    void run(course.module_id, async () => {
      // Also after a refusal: the list may be old, for example when it was unlocked in another tab.
      try { setDone((await api<{ message: string }>(`/courses/${course.module_id}/unlock`, { method: 'POST', token })).message) } finally { setAsking(null); reload() }
    })
  }

  return (
    <div className="wallet-columns">
      <aside>
        <section className="panel wallet-balance">
          <h2><Coins size={17} aria-hidden="true" />Balance</h2>
          <strong><CountUp value={balance} /></strong><span>tokens</span>
          <dl><div><dt>Mission XP</dt><dd>{xp.toLocaleString()}</dd></div><div><dt>Tier</dt><dd>{tier}</dd></div></dl>
          <p>Mission XP comes only from daily missions. The lab XP in the top bar is counted apart and does not change your tokens or tier.</p>
        </section>
        <section className="panel wallet-history">
          <h2>Latest changes</h2>
          {transactions.length ? <ol>{transactions.map(item => (
            <li key={item.transaction_id}><div><b>{transactionText(item, courses.data)}</b><small>{day(item.created_at)}</small></div><strong className={item.amount > 0 ? 'plus' : ''}>{signed(item.amount)}</strong></li>
          ))}</ol> : <p>Nothing yet.</p>}
        </section>
      </aside>

      <section className="catalogue" aria-label="Course catalogue">
        <p className="panel catalogue-note">The modules have no pages on this website yet. Unlocking one takes the tokens and saves the module to your account, so it is yours when the page arrives.</p>
        {/* The row itself changes to "Unlocked", so this is only for screen readers. */}
        <p className="visually-hidden" role="status">{done}</p>
        {byLevel(courses.data).map(group => (
          <section className="panel catalogue-level" key={group.level} aria-labelledby={`level-${group.level}`}>
            <h2 id={`level-${group.level}`}>{group.name}</h2>
            <ul>{group.courses.map(course => (
              <li key={course.module_id}>
                <code>{course.module_id.replace('MOD-', '')}</code>
                <b>{course.title}</b>
                {course.unlocked ? <span className="catalogue-owned"><Check size={15} aria-hidden="true" />{course.free_core ? 'Always free' : 'Unlocked'}</span>
                  : asking === course.module_id ? (
                    <div className="catalogue-confirm">
                      <button type="button" className="button primary compact" autoFocus disabled={busy !== null} onClick={() => unlock(course)}>{busy === course.module_id ? 'Unlocking…' : `Spend ${course.cost} tokens`}</button>
                      <button type="button" className="button secondary compact" disabled={busy !== null} onClick={() => setAsking(null)}>Cancel</button>
                    </div>
                  ) : course.can_afford ? <button type="button" className="button secondary compact" aria-label={`Unlock ${course.title} for ${course.cost} tokens`} disabled={busy !== null} onClick={() => setAsking(course.module_id)}>{course.cost} tokens</button>
                    : <span className="catalogue-short">{course.cost} tokens, you need {(course.cost - balance).toLocaleString()} more</span>}
                {error && last === course.module_id && <p className="action-error" role="alert">{error}</p>}
              </li>
            ))}</ul>
          </section>
        ))}
      </section>
    </div>
  )
}
