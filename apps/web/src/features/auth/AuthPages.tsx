import { ArrowRight, Check, Copy, Download, KeyRound } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { labs } from '@/features/labs/catalog/labs'
import { BlackHole } from '@/shared/BlackHole'
import { Brand } from '@/shared/Brand'
import { useAuth } from './AuthProvider'
import { EMAIL, Field, FormError, passwordError, Submit, useAuthForm } from './form'
import { useNameCheck } from './useNameCheck'
import './auth.css'

/** Where to go after signing in: the page that sent the visitor here, or home. */
function useReturnPath() {
  const state = useLocation().state as { from?: unknown } | null
  return typeof state?.from === 'string' && /^\/(?!\/)/.test(state.from) ? state.from : '/'
}

function AuthLayout({ title, intro, children, footer }: { title: string; intro: string; children: ReactNode; footer?: ReactNode }) {
  const from = useReturnPath()
  useEffect(() => { document.title = `${title} · Vacuum in the Void` }, [title])
  return (
    <div className="auth-page">
      <BlackHole centerX={0.32} />
      <header className="auth-brand always-dark"><Brand /></header>
      <section className="auth-pitch always-dark" aria-hidden="true">
        <p>Every attack leaves a trail.</p>
        <span>Learn to follow it in {labs.length} hands-on labs that run safely in your browser.</span>
      </section>
      <main className="auth-panel">
        <div className="auth-card">
          <h1>{title}</h1>
          <p className="auth-intro">{intro}</p>
          {children}
          {footer && <p className="auth-switch">{footer}</p>}
          {footer && <Link className="auth-guest" to={from}>Continue as guest <ArrowRight size={14} /></Link>}
        </div>
      </main>
    </div>
  )
}

export function LoginPage() {
  const { user, login } = useAuth()
  const from = useReturnPath()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const form = useAuthForm(() => ({
    ...(EMAIL.test(email.trim()) ? {} : { email: 'Enter a valid email address' }),
    ...(password ? {} : { password: 'Enter your password' }),
  }), () => login({ email: email.trim(), password, remember }))

  if (user) return <Navigate to={from} replace />
  return (
    <AuthLayout title="Welcome back" intro="Sign in to pick up your labs where you left off." footer={<>New here? <Link to="/register" state={{ from }}>Create an account</Link></>}>
      <form ref={form.formRef} onSubmit={form.onSubmit} noValidate>
        <FormError text={form.formError} />
        <Field label="Email" name="email" type="email" value={email} error={form.errors.email} autoComplete="email" autoFocus onChange={value => { setEmail(value); form.clear('email') }} />
        <Field label="Password" name="password" type="password" value={password} error={form.errors.password} autoComplete="current-password" onChange={value => { setPassword(value); form.clear('password') }} />
        <div className="auth-row"><label className="auth-remember"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} />Keep me signed in</label><Link to="/recover" state={{ from }}>Forgot password?</Link></div>
        <Submit busy={form.busy} label="Sign in" busyLabel="Signing in…" />
      </form>
    </AuthLayout>
  )
}

const USERNAME = /^[a-zA-Z0-9_]{3,50}$/

export function RegisterPage() {
  const { user, register, recoveryCode } = useAuth()
  const from = useReturnPath()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const name = username.trim()
  const nameCheck = useNameCheck(name, USERNAME.test(name))
  const form = useAuthForm(() => ({
    ...(name.length < 3 ? { username: 'At least 3 characters' } : name.length > 50 ? { username: 'At most 50 characters' } : /^[a-zA-Z0-9_]+$/.test(name) ? {} : { username: 'Only letters, numbers and underscore' }),
    ...(EMAIL.test(email.trim()) ? {} : { email: 'Enter a valid email address' }),
    ...(passwordError(password) ? { password: passwordError(password)! } : {}),
  }), () => register({ username: name, email: email.trim(), password }))

  if (user) return recoveryCode ? <RecoveryCodeScreen code={recoveryCode} from={from} /> : <Navigate to={from} replace />
  return (
    <AuthLayout title="Create your account" intro="Anything you finished as a guest on this device moves into it." footer={<>Already have an account? <Link to="/login" state={{ from }}>Sign in</Link></>}>
      <form ref={form.formRef} onSubmit={form.onSubmit} noValidate>
        <FormError text={form.formError} />
        <Field label="Username" name="username" value={username} error={form.errors.username} autoComplete="username" autoFocus onChange={value => { setUsername(value); form.clear('username') }}
          hint={nameCheck && <small role="status" className={`auth-rule ${nameCheck === 'free' ? 'met' : 'taken'}`}>{nameCheck === 'free' ? <><Check size={13} />This name is free</> : 'This name is already taken'}</small>} />
        <Field label="Email" name="email" type="email" value={email} error={form.errors.email} autoComplete="email" onChange={value => { setEmail(value); form.clear('email') }} />
        <Field
          label="Password" name="password" type="password" value={password} error={form.errors.password} autoComplete="new-password" onChange={value => { setPassword(value); form.clear('password') }}
          hint={<small className={`auth-rule ${password.length >= 8 ? 'met' : ''}`}>{password.length >= 8 && <Check size={13} />}At least 8 characters</small>}
        />
        <Submit busy={form.busy} label="Create account" busyLabel="Creating account…" />
      </form>
    </AuthLayout>
  )
}

export function RecoverPage() {
  const { user, recover, recoveryCode } = useAuth()
  const from = useReturnPath()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const form = useAuthForm(() => ({
    ...(EMAIL.test(email.trim()) ? {} : { email: 'Enter a valid email address' }),
    ...(code.trim() ? {} : { recovery_code: 'Enter your recovery code' }),
    ...(passwordError(password) ? { password: passwordError(password)! } : {}),
  }), () => recover({ email: email.trim(), recoveryCode: code, password }))

  if (user) return recoveryCode ? <RecoveryCodeScreen code={recoveryCode} from={from} /> : <Navigate to={from} replace />
  return (
    <AuthLayout title="Set a new password" intro="Use the recovery code you saved when you created your account." footer={<>Remembered it? <Link to="/login" state={{ from }}>Sign in</Link></>}>
      <form ref={form.formRef} onSubmit={form.onSubmit} noValidate>
        <FormError text={form.formError} />
        <Field label="Email" name="email" type="email" value={email} error={form.errors.email} autoComplete="email" autoFocus onChange={value => { setEmail(value); form.clear('email') }} />
        <Field label="Recovery code" name="recovery_code" value={code} error={form.errors.recovery_code} autoComplete="off" onChange={value => { setCode(value); form.clear('recovery_code') }} hint={<small className="auth-rule">Four groups of five letters and numbers</small>} />
        <Field label="New password" name="password" type="password" value={password} error={form.errors.password} autoComplete="new-password" onChange={value => { setPassword(value); form.clear('password') }} />
        <Submit busy={form.busy} label="Save and sign in" busyLabel="Saving…" />
      </form>
    </AuthLayout>
  )
}

function RecoveryCodeScreen({ code, from }: { code: string; from: string }) {
  const { dismissRecoveryCode } = useAuth()
  return (
    <AuthLayout title="Save your recovery code" intro="If you forget your password, this code is the only way back in. We cannot show it again.">
      <RecoveryCode code={code} />
      <Link className="button primary full auth-submit" to={from} replace onClick={dismissRecoveryCode}>I saved it <ArrowRight size={16} /></Link>
    </AuthLayout>
  )
}

export function RecoveryCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  // The clipboard is only available on https and localhost; the code can always be selected by hand.
  const copy = () => { void navigator.clipboard?.writeText(code).then(() => setCopied(true)).catch(() => undefined) }
  return (
    <div className="recovery-code">
      <KeyRound size={20} aria-hidden="true" />
      <code>{code}</code>
      <div>
        <button type="button" className="button secondary compact" onClick={copy}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy'}</button>
        <a className="button secondary compact" download="vacuum-recovery-code.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(`Vacuum in the Void recovery code\n${code}\n`)}`}><Download size={14} />Download</a>
      </div>
    </div>
  )
}
