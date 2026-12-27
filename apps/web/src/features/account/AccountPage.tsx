import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { RecoveryCode } from '@/features/auth/AuthPages'
import { useAuth, type ProfileChange } from '@/features/auth/AuthProvider'
import { Field, FormError, passwordError, Submit, useAuthForm } from '@/features/auth/form'
import { countries, regionsOf } from '@/features/leaderboard/regions'
import { syncText, useSyncState } from '@/features/progress/sync'
import { BlockedPeople } from '@/features/team/BlockedPeople'
import { ApiError } from '@/shared/api'
import '@/features/auth/auth.css'
import './account.css'

export function AccountPage() {
  const { user } = useAuth()
  const sync = useSyncState()
  if (!user) return <Navigate to="/login" replace state={{ from: '/account' }} />
  return (
    <main className="page account-page">
      <header className="page-heading"><div><h1>Your account</h1><p>{user.username} · {user.email}</p></div></header>
      <section className="panel account-section"><div><h2>Progress</h2><p role="status">{syncText[sync]}</p></div></section>
      <LeaderboardSetting />
      <BlockedPeople />
      <PasswordForm />
      <RecoveryForm />
      <DeleteForm />
    </main>
  )
}

function LeaderboardSetting() {
  const { user, updateProfile } = useAuth()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const visible = user?.show_on_leaderboard ?? false
  const regions = regionsOf(user?.country)
  async function save(change: ProfileChange) {
    setBusy(true); setError('')
    try { await updateProfile(change) } catch (problem) { setError(problem instanceof ApiError ? problem.message : 'Could not save that.') }
    setBusy(false)
  }
  return (
    <section className="panel account-section">
      <div><h2>Leaderboard</h2><p>Other visitors see your username, XP and number of finished rooms. Never your email.</p>{user?.country !== undefined && <p>Choose where you are from to join the ranking of your country and region. We never look up your location; leave it empty if you like.</p>}{error && <p className="account-error" role="alert">{error}</p>}</div>
      <div className="account-choices">
        <button type="button" role="switch" aria-checked={visible} className="toggle" disabled={busy} onClick={() => save({ show_on_leaderboard: !visible })}><i /><span>{visible ? 'Listed' : 'Not listed'}</span></button>
        {user?.country !== undefined && <label>Country<select value={user.country ?? ''} disabled={busy} onChange={event => save({ country: event.target.value || null })}><option value="">Not given</option>{countries.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>}
        {regions.length > 0 && <label>Region<select value={user?.region ?? ''} disabled={busy} onChange={event => save({ region: event.target.value || null })}><option value="">Not given</option>{regions.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>}
      </div>
    </section>
  )
}

function PasswordForm() {
  const { changePassword } = useAuth()
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [saved, setSaved] = useState(false)
  const form = useAuthForm(() => ({
    ...(current ? {} : { current_password: 'Enter your current password' }),
    ...(passwordError(password) ? { password: passwordError(password)! } : {}),
  }), async () => { await changePassword({ current, password }); setCurrent(''); setPassword(''); setSaved(true) })
  return (
    <section className="panel account-section">
      <div><h2>Password</h2><p>Changing it signs you out on every other device.</p>{saved && <p className="account-ok" role="status">Password changed.</p>}</div>
      <form ref={form.formRef} onSubmit={event => { setSaved(false); void form.onSubmit(event) }} noValidate>
        <FormError text={form.formError} />
        <Field label="Current password" name="current_password" type="password" value={current} error={form.errors.current_password} autoComplete="current-password" onChange={value => { setCurrent(value); form.clear('current_password') }} />
        <Field label="New password" name="password" type="password" value={password} error={form.errors.password} autoComplete="new-password" onChange={value => { setPassword(value); form.clear('password') }} />
        <Submit busy={form.busy} label="Change password" busyLabel="Saving…" />
      </form>
    </section>
  )
}

function RecoveryForm() {
  const { newRecoveryCode } = useAuth()
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const form = useAuthForm((): Record<string, string> => password ? {} : { password: 'Enter your password' }, async () => { setCode(await newRecoveryCode(password)); setPassword('') })
  return (
    <section className="panel account-section">
      <div><h2>Recovery code</h2><p>Lost your code, or never had one? Make a new one. The old code stops working.</p></div>
      {code ? <RecoveryCode code={code} /> : (
        <form ref={form.formRef} onSubmit={form.onSubmit} noValidate>
          <FormError text={form.formError} />
          <Field label="Password" name="password" type="password" value={password} error={form.errors.password} autoComplete="current-password" onChange={value => { setPassword(value); form.clear('password') }} />
          <Submit busy={form.busy} label="Make a new code" busyLabel="Making…" />
        </form>
      )}
    </section>
  )
}

function DeleteForm() {
  const { deleteAccount } = useAuth()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const form = useAuthForm((): Record<string, string> => password ? {} : { password: 'Enter your password' }, () => deleteAccount(password))
  return (
    <section className="panel account-section account-danger">
      <div><h2>Delete account</h2><p>Removes your account and all its progress from the server and this browser. This cannot be undone.</p></div>
      {open ? (
        <form ref={form.formRef} onSubmit={form.onSubmit} noValidate>
          <FormError text={form.formError} />
          <Field label="Password" name="password" type="password" value={password} error={form.errors.password} autoComplete="current-password" onChange={value => { setPassword(value); form.clear('password') }} />
          <div className="account-actions"><button type="button" className="button secondary" onClick={() => setOpen(false)}>Keep my account</button><button type="submit" className="button danger-soft">{form.busy ? 'Deleting…' : 'Delete for good'}</button></div>
        </form>
      ) : <button type="button" className="button danger-soft" onClick={() => setOpen(true)}>Delete account</button>}
    </section>
  )
}
