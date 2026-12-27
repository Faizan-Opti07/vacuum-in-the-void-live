import { Check, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { DataNotice } from '@/features/auth/AccountNotice'
import { useServerData } from '@/shared/useServerData'
import { sha256 as fingerprint } from '@/shared/sha256'
import { certificateNumber, judge, longDate, sheetText, type Verdict, type Verification } from './certificate'
import { CertificateSheet, FingerprintLines } from './CertificateSheet'
import './certificates.css'

const verdicts: Record<Verdict, { title: string; text: string }> = {
  VALID: { title: 'This certificate is real', text: 'The server signed it, nobody changed it, and it has not been revoked.' },
  REVOKED: { title: 'This certificate was revoked', text: 'It was real once, but an instructor has withdrawn it. Do not accept it.' },
  TAMPERED: { title: 'Do not trust this certificate', text: 'Its text no longer matches the signature, so it was changed after it was issued.' },
  WRONG_CODE: { title: 'Do not trust this paper', text: 'The number exists, but the QR code does not carry its fingerprint. Somebody may have put the number on another certificate.' },
}

/** Public: employers and teachers check a certificate here without an account. */
export function VerifyPage() {
  const { certificateId = '' } = useParams()
  return (
    <main className="page verify-page">
      <header className="page-heading"><div><h1>Check a certificate</h1><p>Type the number printed on it, or scan its QR code. You do not need an account.</p></div></header>
      <VerifyForm key={certificateId} opened={certificateId} />
      {certificateId && <Result typed={certificateId} />}
    </main>
  )
}

function VerifyForm({ opened }: { opened: string }) {
  const [text, setText] = useState(opened)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  function submit(event: FormEvent) {
    event.preventDefault()
    const number = certificateNumber(text)
    if (number) navigate(`/verify/${number}`)
    else setError('A certificate number looks like VV-2026-AB3DE9.')
  }
  return (
    <form className="panel verify-form" onSubmit={submit} noValidate>
      <label htmlFor="certificate-number">Certificate number</label>
      <div><input id="certificate-number" value={text} placeholder="VV-2026-AB3DE9" autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={Boolean(error)} aria-describedby={error ? 'certificate-error' : undefined} onChange={event => { setText(event.target.value); setError('') }} /><button type="submit" className="button primary">Check</button></div>
      {error && <p className="action-error" id="certificate-error" role="alert">{error}</p>}
    </form>
  )
}

function Result({ typed }: { typed: string }) {
  const number = certificateNumber(typed)
  const code = useSearchParams()[0].get('code')
  const [answer, reload] = useServerData<Verification>(number && `/verify/${number}`)
  if (!number) return <section className="panel verify-result bad"><h2>That is not a certificate number</h2><p>A certificate number looks like VV-2026-AB3DE9.</p></section>
  if (answer.state === 'error' && answer.status === 404) return <section className="panel verify-result bad" role="status"><h2>No such certificate</h2><p>This server never issued {number}. Check the number for typing mistakes.</p></section>
  if (answer.state !== 'ready') return <DataNotice data={answer} what="certificates" reload={reload} />

  const { checks, certificate, algorithm, sha256, signature, canonical_payload: payload } = answer.data
  const own = fingerprint(payload)
  const verdict = judge(answer.data, own, code)
  const text = verdict === 'VALID' ? sheetText(answer.data) : null
  const rows: Array<[boolean, string]> = [
    [own === sha256, own === sha256 ? 'Your browser worked out the same fingerprint from the text' : 'Your browser gets another fingerprint from the text'],
    ...(code === null ? [] : [[verdict !== 'WRONG_CODE', verdict !== 'WRONG_CODE' ? 'The scanned QR code carries this fingerprint' : 'The scanned QR code carries another fingerprint'] as [boolean, string]]),
    [checks.signature_valid, checks.signature_valid ? 'The signature belongs to this server' : 'The signature is not valid'],
    [!checks.revoked, checks.revoked ? 'It has been revoked' : 'It has not been revoked'],
  ]
  return (
    <>
      <section className={`panel verify-result ${verdict === 'VALID' ? 'good' : 'bad'}`} role="status">
        <h2>{verdicts[verdict].title}</h2>
        <p>{verdicts[verdict].text}</p>
        <ul>{rows.map(([ok, line]) => <li key={line} className={ok ? 'ok' : ''}>{ok ? <Check size={17} aria-hidden="true" /> : <X size={17} aria-hidden="true" />}{line}</li>)}</ul>
        <dl className="fingerprints always-dark">
          <div><dt>Fingerprint when it was signed</dt><dd><FingerprintLines sha256={sha256} /><code>{sha256}</code></dd></div>
          <div><dt>Worked out by your browser just now</dt><dd><FingerprintLines sha256={own} /><code>{own}</code></dd></div>
        </dl>
      </section>
      {text && <CertificateSheet text={text} />}
      <section className="panel verify-result">
        {/* Changed text is not repeated here: somebody could mistake it for the real content. */}
        {certificate && verdict !== 'TAMPERED' && (
          <dl>
            <div><dt>Given to</dt><dd>{certificate.name ? `${certificate.name} (account ${certificate.student})` : certificate.student}</dd></div>
            <div><dt>Course</dt><dd>{certificate.course}</dd></div>
            {certificate.practical_score !== undefined && <div><dt>Security score</dt><dd>{certificate.practical_score} of 100</dd></div>}
            <div><dt>Issued</dt><dd>{longDate(certificate.issued_at)}</dd></div>
            <div><dt>{certificate.name ? 'What it shows' : 'What was tested'}</dt><dd>{certificate.tested_scope}{certificate.name && '. The learner did this online and chose the name; it was not a supervised exam.'}</dd></div>
          </dl>
        )}
        <details>
          <summary>Check the signature yourself</summary>
          <p>{algorithm}. Hash the signed text, then check the signature with the <a href="/api/verify/public-key" target="_blank" rel="noreferrer">server’s public key</a>.</p>
          <h3>Signature</h3><pre>{signature}</pre>
          <h3>Signed text</h3><pre>{payload}</pre>
        </details>
      </section>
    </>
  )
}
