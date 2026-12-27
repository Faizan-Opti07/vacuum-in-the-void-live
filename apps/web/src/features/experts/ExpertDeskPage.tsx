import { BadgeCheck, Check, Copy, Hourglass, Radio } from 'lucide-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { DataNotice, SignInFirst } from '@/features/auth/AccountNotice'
import { useAuth } from '@/features/auth/AuthProvider'
import { Field, FormError, Submit, useAuthForm, type Fields } from '@/features/auth/form'
import { api } from '@/shared/api'
import { useServerAction, useServerData } from '@/shared/useServerData'
import { skills, type OwnExpert } from './experts'
import { useSessions } from './useSessions'
import { SessionList } from './SessionList'
import '@/features/auth/auth.css'
import './experts.css'

/** Where an expert applies, sees the result of the check, and plans live sessions. */
export function ExpertDeskPage() {
  const { user, token } = useAuth()
  const [own, reload] = useServerData<{ expert: OwnExpert | null }>(user ? '/experts/me' : null, token)
  const [editing, setEditing] = useState(false)
  useEffect(() => { document.title = 'Expert desk · Vacuum in the Void' }, [])
  const expert = own.state === 'ready' ? own.data.expert : null
  return (
    <main className="page expert-desk">
      <header className="page-heading"><div><h1>Expert desk</h1><p>Your expert profile and your live sessions.</p></div><Link className="button secondary" to="/experts">Constellation</Link></header>
      {!user ? <SignInFirst><h2>Share what you know</h2><p>Sign in with your account, then tell us about your work. An admin checks who you are before your profile is shown.</p></SignInFirst>
        : own.state !== 'ready' ? <DataNotice data={own} what="experts" reload={reload} />
          : !expert ? <ProfileForm onSaved={reload} /> : <>
            <Status expert={expert} />
            {expert.status === 'verified' && !editing && <Sessions me={user.user_id} />}
            {editing || expert.status === 'rejected' ? <ProfileForm expert={expert} onSaved={() => { setEditing(false); reload() }} onCancel={editing ? () => setEditing(false) : undefined} />
              : <div className="desk-actions"><button type="button" className="button secondary" onClick={() => setEditing(true)}>Edit profile</button><RemoveProfile onRemoved={reload} /></div>}
          </>}
    </main>
  )
}

function Status({ expert }: { expert: OwnExpert }) {
  const [copied, setCopied] = useState(false)
  if (expert.status === 'verified') return <section className="panel desk-status good"><BadgeCheck size={26} aria-hidden="true" /><div><h2>You are verified, {expert.full_name}</h2><p>Your star is on the Constellation page. If you change your name, job, company, years or profile link, an admin checks you again.</p></div></section>
  if (expert.status === 'rejected') return <section className="panel desk-status bad"><Hourglass size={26} aria-hidden="true" /><div><h2>Not verified</h2><p>The admin wrote: “{expert.review_note}”</p><p>Change your details below and send them again.</p></div></section>
  return (
    <section className="panel desk-status"><Hourglass size={26} aria-hidden="true" /><div>
      <h2>One step left: show that the profile is yours</h2>
      <p>Put this code anywhere in the text of <a href={expert.profile_url} target="_blank" rel="noopener noreferrer nofollow">your public profile</a>, for example under “About”. Only you can change that page, so it proves who you are. An admin looks for it; afterwards you can remove it.</p>
      <div className="proof-code"><code>{expert.proof_code}</code><button type="button" className="button secondary compact" onClick={() => { void navigator.clipboard?.writeText(expert.proof_code).then(() => setCopied(true)).catch(() => undefined) }}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Copied' : 'Copy'}</button></div>
    </div></section>
  )
}

function Area({ label, name, value, most, rows, error, onChange, hint }: { label: string; name: string; value: string; most: number; rows: number; error?: string; hint?: ReactNode; onChange: (value: string) => void }) {
  const id = useId()
  return <div className={`expert-area ${error ? 'invalid' : ''}`}><label htmlFor={id}>{label}</label><textarea id={id} name={name} rows={rows} maxLength={most} value={value} aria-invalid={Boolean(error)} aria-describedby={`${id}-note`} onChange={event => onChange(event.target.value)} /><small id={`${id}-note`}>{error ?? hint ?? `${value.length} of ${most}`}</small></div>
}

function ProfileForm({ expert, onSaved, onCancel }: { expert?: OwnExpert; onSaved: () => void; onCancel?: () => void }) {
  const { token } = useAuth()
  const [values, setValues] = useState({ full_name: expert?.full_name ?? '', headline: expert?.headline ?? '', company: expert?.company ?? '', years: String(expert?.years ?? ''), bio: expert?.bio ?? '', profile_url: expert?.profile_url ?? '' })
  const [chosen, setChosen] = useState<string[]>(expert?.skills ?? [])
  const form = useAuthForm((): Fields => ({
    ...(values.full_name.trim().length < 2 && { full_name: 'Enter your full name' }),
    ...(values.headline.trim().length < 2 && { headline: 'Enter your job title' }),
    ...(!/^\d{1,2}$/.test(values.years.trim()) && { years: 'Enter a number, such as 5' }),
    ...(!/^https:\/\/\S+\.\S+/.test(values.profile_url.trim()) && { profile_url: 'Enter the full address, starting with https://' }),
    ...(!chosen.length && { skills: 'Choose at least one field' }),
    ...(values.bio.trim().length < 40 && { bio: 'Write at least 40 characters about your work' }),
  }), async () => { await api('/experts/me', { method: 'PUT', token: token ?? undefined, body: { ...values, years: Number(values.years), skills: chosen } }); onSaved() })
  const field = (name: keyof typeof values, label: string, autoComplete: string, hint?: ReactNode) => (
    <Field label={label} name={name} value={values[name]} error={form.errors[name]} autoComplete={autoComplete} hint={hint} onChange={value => { setValues(old => ({ ...old, [name]: value })); form.clear(name) }} />
  )
  return (
    <form className="panel expert-form" ref={form.formRef} onSubmit={form.onSubmit} noValidate>
      <div><h2>{expert ? 'Your profile' : 'Tell us about your work'}</h2><p>Everything here is shown to visitors once you are verified. Your email is never shown.</p></div>
      <FormError text={form.formError} />
      <div className="expert-form-grid">
        {field('full_name', 'Full name', 'name')}
        {field('headline', 'Job title', 'organization-title')}
        {field('company', 'Company (optional)', 'organization')}
        {field('years', 'Years in security', 'off')}
      </div>
      {field('profile_url', 'Public profile, such as LinkedIn, GitHub or your company page', 'url')}
      <fieldset aria-describedby={form.errors.skills ? 'skills-error' : undefined}><legend>Your fields, up to 5</legend>
        <div className="skill-filter">{Object.entries(skills).map(([id, name]) => { const on = chosen.includes(id); return <button type="button" key={id} aria-pressed={on} disabled={!on && chosen.length >= 5} onClick={() => { setChosen(old => on ? old.filter(item => item !== id) : [...old, id]); form.clear('skills') }}>{name}</button> })}</div>
        {form.errors.skills && <small id="skills-error" className="expert-error">{form.errors.skills}</small>}
      </fieldset>
      <Area label="What you do, in your own words" name="bio" rows={4} most={600} value={values.bio} error={form.errors.bio} onChange={bio => { setValues(old => ({ ...old, bio })); form.clear('bio') }} />
      <div className="desk-actions"><Submit busy={form.busy} label={expert ? 'Save' : 'Send application'} busyLabel="Sending…" />{onCancel && <button type="button" className="button secondary" onClick={onCancel}>Cancel</button>}</div>
    </form>
  )
}

function RemoveProfile({ onRemoved }: { onRemoved: () => void }) {
  const { token } = useAuth()
  const { busy, error, run } = useServerAction()
  const [sure, setSure] = useState(false)
  if (!sure) return <button type="button" className="button danger-soft" onClick={() => setSure(true)}>Remove profile</button>
  return <span className="desk-sure" role="alert">{error || 'This also cancels your planned sessions.'}<button type="button" className="button danger-soft" disabled={busy !== null} onClick={() => void run('remove', async () => { await api('/experts/me', { method: 'DELETE', token: token ?? undefined }); onRemoved() })}>Yes, remove it</button><button type="button" className="button secondary" onClick={() => setSure(false)}>Keep it</button></span>
}

function Sessions({ me }: { me: string }) {
  const { token } = useAuth()
  const navigate = useNavigate()
  const [sessions, reload] = useSessions()
  const { busy, error, run } = useServerAction()
  const own = sessions.state === 'ready' ? sessions.data.filter(item => item.expert.id === me) : []
  const [values, setValues] = useState({ title: '', about: '', at: '', minutes: 45, seats: 8 })
  const [now, setNow] = useState(false)
  const form = useAuthForm((): Fields => ({
    ...(values.title.trim().length < 2 && { title: 'Enter a title' }),
    ...(!now && !(Date.parse(values.at) > Date.now()) && { starts_at: 'Choose a day and a time in the future' }),
  }), async () => {
    const { title, about, minutes, seats, at } = values
    const made = await api<{ id: string }>('/experts/sessions', { method: 'POST', token: token ?? undefined, body: { title, about, minutes, seats, ...(!now && { starts_at: new Date(at).toISOString() }) } })
    if (now) { void navigate(`/experts/live/${made.id}`); return }
    setValues(old => ({ ...old, title: '', about: '', at: '' })); reload()
  })
  const change = (part: Partial<typeof values>) => setValues(old => ({ ...old, ...part }))
  return (
    <>
      {own.length > 0 && <section aria-labelledby="own-title"><h2 id="own-title">Your sessions</h2><SessionList sessions={own} reload={reload} />
        <div className="desk-cancel">{own.filter(item => item.status === 'planned').map(item => <button type="button" key={item.id} className="button danger-soft compact" disabled={busy !== null} onClick={() => void run(item.id, async () => { await api(`/experts/sessions/${item.id}`, { method: 'DELETE', token: token ?? undefined }); reload() })}>Cancel “{item.title}”</button>)}</div>
        {error && <p className="expert-problem" role="alert">{error}</p>}</section>}
      <form className="panel expert-form" ref={form.formRef} onSubmit={form.onSubmit} noValidate>
        <div><h2>Plan a live session</h2><p>You talk by video to a small group. Learners listen, send questions, and speak only when you give them the word.</p></div>
        <FormError text={form.formError} />
        <Field label="Title" name="title" value={values.title} error={form.errors.title} autoComplete="off" onChange={title => { change({ title }); form.clear('title') }} />
        <Area label="What you will talk about (optional)" name="about" rows={2} most={500} value={values.about} error={form.errors.about} onChange={about => change({ about })} />
        <div className="when-choice" role="group" aria-label="When"><button type="button" aria-pressed={!now} onClick={() => setNow(false)}>Plan it</button><button type="button" aria-pressed={now} onClick={() => setNow(true)}><Radio size={15} aria-hidden="true" />Right now</button></div>
        <div className="expert-form-grid">
          {!now && <label className={`expert-select ${form.errors.starts_at ? 'invalid' : ''}`}>Day and time, in your time zone<input type="datetime-local" value={values.at} aria-invalid={Boolean(form.errors.starts_at)} onChange={event => { change({ at: event.target.value }); form.clear('starts_at') }} />{form.errors.starts_at && <small>{form.errors.starts_at}</small>}</label>}
          <label className="expert-select">Length<select value={values.minutes} onChange={event => change({ minutes: Number(event.target.value) })}>{[15, 30, 45, 60, 90, 120].map(item => <option key={item} value={item}>{item} minutes</option>)}</select></label>
          <label className="expert-select">Seats<select value={values.seats} onChange={event => change({ seats: Number(event.target.value) })}>{[1, 2, 4, 6, 8, 10, 12].map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        </div>
        <Submit busy={form.busy} label={now ? 'Open the room' : 'Plan session'} busyLabel="Saving…" />
      </form>
    </>
  )
}
