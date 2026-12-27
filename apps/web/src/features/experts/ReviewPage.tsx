import { ArrowUpRight, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { DataNotice, SignInFirst } from '@/features/auth/AccountNotice'
import { useAuth } from '@/features/auth/AuthProvider'
import { api } from '@/shared/api'
import { useServerAction, useServerData } from '@/shared/useServerData'
import { job, skills, type Application } from './experts'
import './experts.css'

/** For admins: look at the proof, then say yes or no. */
export function ReviewPage() {
  const { user, token } = useAuth()
  const admin = user?.role === 'admin'
  const [list, reload] = useServerData<Application[]>(admin ? '/experts/requests' : null, token)
  useEffect(() => { document.title = 'Check experts · Vacuum in the Void' }, [])
  const waiting = list.state === 'ready' ? list.data.filter(item => item.status === 'pending') : []
  const done = list.state === 'ready' ? list.data.filter(item => item.status !== 'pending') : []
  return (
    <main className="page expert-desk">
      <header className="page-heading"><div><h1>Check experts</h1><p>The badge is only worth something if every person was really checked.</p></div><Link className="button secondary" to="/experts">Constellation</Link></header>
      {!user ? <SignInFirst><h2>For admins</h2><p>Sign in with an admin account.</p></SignInFirst>
        : !admin ? <section className="panel account-notice"><h2>For admins</h2><p>Only an admin can check applications.</p></section>
          : list.state !== 'ready' ? <DataNotice data={list} what="experts" reload={reload} /> : <>
            {waiting.length ? waiting.map(item => <Check key={`${item.id}-${item.version}`} item={item} own={item.id === user.user_id} onDone={reload} />) : <p className="panel experts-none">Nobody is waiting.</p>}
            {done.length > 0 && <section><h2>Checked before</h2>{done.map(item => <Check key={`${item.id}-${item.version}-${item.status}`} item={item} own={item.id === user.user_id} onDone={reload} />)}</section>}
          </>}
    </main>
  )
}

function Check({ item, own, onDone }: { item: Application; own: boolean; onDone: () => void }) {
  const { token } = useAuth()
  const { busy, error, run } = useServerAction()
  const [seen, setSeen] = useState(false)
  const [note, setNote] = useState('')
  const [refusing, setRefusing] = useState(false)
  const verified = item.status === 'verified'
  const send = (yes: boolean) => run(yes ? 'yes' : 'no', async () => { await api(`/experts/${item.id}/review/${item.version}`, { method: 'POST', token: token ?? undefined, body: { verified: yes, proof_seen: seen, note } }); onDone() })
  return (
    <article className="panel review-card">
      <header><div><h3>{item.full_name}{item.is_sample && <span className="expert-sample">Sample</span>}</h3><p>{job(item)} · {item.years} years · account “{item.username}”</p></div>{item.status !== 'pending' && <em className={item.status}>{verified ? 'Verified' : 'Not verified'}{item.reviewed_by && ` by ${item.reviewed_by}`}</em>}</header>
      <p>{item.bio}</p><p className="review-skills">{item.skills.map(id => skills[id] ?? id).join(', ')}</p>
      {!verified && <ol>
        <li>Open the profile: <a href={item.profile_url} target="_blank" rel="noopener noreferrer nofollow">{item.profile_url}<ArrowUpRight size={14} aria-hidden="true" /></a></li>
        <li>Look for this code on that page: <code>{item.proof_code}</code></li>
        <li>Compare the name, job and years with what is written above.</li>
      </ol>}
      {own ? <p className="expert-problem">This is your own profile. Another admin has to check it.</p> : <>
        {!verified && <label className="review-seen"><input type="checkbox" checked={seen} onChange={event => setSeen(event.target.checked)} />I saw the code on the profile page, and the details match</label>}
        {refusing && <label className="expert-area">Reason, which the person will read<textarea rows={2} maxLength={300} value={note} onChange={event => setNote(event.target.value)} /></label>}
        {error && <p className="expert-problem" role="alert">{error}</p>}
        <div className="desk-actions">
          {!verified && !refusing && <button type="button" className="button primary" disabled={!seen || busy !== null} onClick={() => void send(true)}><ShieldCheck size={16} />Verify</button>}
          {refusing ? <><button type="button" className="button danger-soft" disabled={busy !== null || note.trim().length < 5} onClick={() => void send(false)}>{verified ? 'Take the badge away' : 'Refuse'}</button><button type="button" className="button secondary" onClick={() => setRefusing(false)}>Back</button></>
            : item.status !== 'rejected' && <button type="button" className="button danger-soft" onClick={() => setRefusing(true)}>{verified ? 'Take the badge away' : 'Refuse'}</button>}
        </div>
      </>}
    </article>
  )
}
