import { Check, Minus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { DataNotice, SignInFirst } from '@/features/auth/AccountNotice'
import { useAuth } from '@/features/auth/AuthProvider'
import { useProgressStats } from '@/features/progress/progressStore'
import { api } from '@/shared/api'
import { useServerAction, useServerData } from '@/shared/useServerData'
import { COURSE_NAME, finishedLine, longDate, sheetText, type Certificate, type Eligibility, type Verification } from './certificate'
import { CertificateSheet, CertificateWithActions } from './CertificateSheet'
import { courseProgress } from './course'
import './certificates.css'

export function CertificatesPage() {
  const { user, token } = useAuth()
  return (
    <main className="page certificates-page">
      <header className="page-heading"><div><h1>Certificates</h1><p>Signed by the server, so anyone can check that they are real.</p></div><Link className="button secondary" to="/verify">Check a certificate</Link></header>
      {user && token
        ? <CertificatesView token={token} username={user.username} />
        : <><CoursePreview name="Your name" /><SignInFirst><h2>Certificates belong to an account</h2><p>Sign in to get yours. What you finished as a guest moves into the account you create. Checking somebody else’s certificate needs no account.</p></SignInFirst></>}
    </main>
  )
}

function CertificatesView({ token, username }: { token: string; username: string }) {
  const [list, reload] = useServerData<Certificate[]>('/certificates', token)
  if (list.state !== 'ready') return <>{list.state !== 'loading' && <CoursePreview name={username} />}<DataNotice data={list} what="certificates" reload={reload} /></>
  const held = list.data.filter(item => !item.is_revoked)
  const hasCourse = held.some(item => item.course_name === COURSE_NAME)
  return (
    <>
      {!hasCourse && <CoursePreview name={username} token={token} issued={reload} />}
      {held.map(item => <HeldCertificate key={item.certificate_id} certificate={item} />)}
      <NetworkAssessment token={token} heldCourses={held.map(item => item.course_name)} issued={reload} />
      {list.data.filter(item => item.is_revoked).map(item => (
        <article className="panel certificate-revoked" key={item.certificate_id}><h2>{item.course_name}<span className="badge danger">REVOKED</span></h2><p><code>{item.certificate_id}</code>, {longDate(item.issued_at)}. An instructor revoked this certificate. The public page says so too.</p></article>
      ))}
    </>
  )
}

/** What the course certificate looks like and what is still missing. With `issued`, it can be made once everything is done. */
function CoursePreview({ name: start, token, issued }: { name: string; token?: string; issued?: () => void }) {
  const [name, setName] = useState(start)
  const { parts, done, total, complete } = courseProgress(useProgressStats())
  const [labs, lessons, cases] = parts.map(part => part.total)
  return (
    <section className="course-certificate" aria-label="Course certificate">
      <CertificateSheet text={{ name: name.trim() || 'Your name', course: COURSE_NAME, line: finishedLine(labs, lessons, cases) }} />
      <div className="panel course-progress">
        <h2>{complete ? 'You finished the whole course' : `${done} of ${total} done`}</h2>
        <p>{complete ? 'Type your name and your certificate is ready.' : 'Finish every lab, lesson and investigation, and this certificate is yours.'}</p>
        <ul>{parts.map(part => <li key={part.name}><Link to={part.to}>{part.name}</Link><span className="progress"><i style={{ width: `${part.done / part.total * 100}%` }} /></span><b>{part.done} of {part.total}</b></li>)}</ul>
        {complete && token && issued && <CourseForm token={token} name={name} setName={setName} issued={issued} />}
      </div>
    </section>
  )
}

function CourseForm({ token, name, setName, issued }: { token: string; name: string; setName: (name: string) => void; issued: () => void }) {
  const { busy, error, run } = useServerAction()
  function submit(event: FormEvent) {
    event.preventDefault()
    void run('issue', async () => { await api('/certificates/course', { method: 'POST', token, body: { name } }); issued(); window.scrollTo({ top: 0 }) })
  }
  return (
    <form className="course-form" onSubmit={submit}>
      <label htmlFor="certificate-name">Name on the certificate</label>
      <div><input id="certificate-name" value={name} maxLength={60} autoComplete="name" required aria-describedby="certificate-name-note" onChange={event => setName(event.target.value)} /><button className="button primary" disabled={busy !== null}>{busy ? 'Signing…' : 'Get my certificate'}</button></div>
      <p id="certificate-name-note">Check the spelling: the name is signed and cannot be changed later. Everyone with the link can read it.</p>
      {error && <p className="action-error" role="alert">{error}</p>}
    </form>
  )
}

function HeldCertificate({ certificate: item }: { certificate: Certificate }) {
  const [answer, reload] = useServerData<Verification>(`/verify/${item.certificate_id}`)
  if (answer.state !== 'ready') return <DataNotice data={answer} what="certificates" reload={reload} />
  const text = answer.data.status === 'VALID' ? sheetText(answer.data) : null
  if (!text) return <section className="panel certificate-revoked" role="alert"><h2>{item.course_name}</h2><p>The server can no longer confirm certificate <code>{item.certificate_id}</code>. Ask an instructor about it.</p></section>
  return <CertificateWithActions text={{ ...text, number: item.certificate_id }} />
}

/** The other certificate: a well-protected network with saved simulations. */
function NetworkAssessment({ token, heldCourses, issued }: { token: string; heldCourses: string[]; issued: () => void }) {
  const [eligibility, reload] = useServerData<Eligibility>('/certificates/eligibility', token)
  const { busy, error, run } = useServerAction()
  if (eligibility.state !== 'ready') return <DataNotice data={eligibility} what="certificates" reload={reload} />
  const { eligible, course_name: course, network, requirements, message } = eligibility.data
  const held = heldCourses.includes(course)
  const issue = () => void run('issue', async () => { try { await api('/certificates', { method: 'POST', token }) } finally { issued(); reload() } })
  return (
    <section className="panel eligibility" aria-labelledby="eligibility-heading">
      <h2 id="eligibility-heading">{course}</h2>
      <p>A second certificate, for protecting a network of your own. {held ? 'You hold it.' : eligible ? 'You meet every requirement.' : 'You cannot get it yet.'}{network && ` Checked on your network “${network.name}”.`}</p>
      {requirements.length > 0
        ? <ul>{requirements.map(item => <li key={item.id} className={item.met ? 'met' : ''}>{item.met ? <Check size={17} aria-hidden="true" /> : <Minus size={17} aria-hidden="true" />}<span><span className="visually-hidden">{item.met ? 'Met: ' : 'Missing: '}</span>{item.detail}</span></li>)}</ul>
        : message && <p className="eligibility-message">{message}</p>}
      {!eligible && !held && <><p>You do all of this in one network of your own: weak services, firewall rules, attacks and the score.</p><Link className="button primary" to={network ? `/networks/${network.network_id}` : '/networks'}>{network ? `Open ${network.name}` : 'Build a network'}</Link></>}
      {eligible && !held && <button type="button" className="button primary" disabled={busy !== null} onClick={issue}>{busy ? 'Signing…' : 'Issue my certificate'}</button>}
      {error && <p className="action-error" role="alert">{error}</p>}
    </section>
  )
}
