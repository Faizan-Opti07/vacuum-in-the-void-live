import { Check, Copy, Printer } from 'lucide-react'
import { useId, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { LogoMark } from '@/shared/Brand'
import { CertificateSky } from './CertificateSky'
import { longDate, type SheetText } from './certificate'
import './certificateSheet.css'

/** A fingerprint as 64 lines, one per character, so two of them can be compared at a glance. */
export function FingerprintLines({ sha256 = '' }: { sha256?: string }) {
  const color = useId()
  return (
    <svg className="fingerprint-lines" viewBox="0 0 254 24" preserveAspectRatio="none" aria-hidden="true">
      <linearGradient id={color} gradientUnits="userSpaceOnUse" x1="0" x2="254" y1="0" y2="0"><stop stopColor="#ff7a45" /><stop offset=".5" stopColor="#ffd08a" /><stop offset="1" stopColor="#fff3dc" /></linearGradient>
      {Array.from({ length: 64 }, (_, i) => { const height = sha256 ? 3 + parseInt(sha256[i], 16) * 1.4 : 2; return <rect key={i} x={i * 4} y={12 - height / 2} width="2" height={height} fill={`url(#${color})`} /> })}
    </svg>
  )
}

/** The certificate itself. Without a number it is a preview, with nothing on it that could pass for a real one. */
export function CertificateSheet({ text }: { text: SheetText }) {
  const { name, course, line, number, issued, sha256 } = text
  return (
    <article className="certificate-sheet always-dark" aria-label={number ? `Certificate ${number}` : 'Preview of the certificate'}>
      <CertificateSky />
      <div className="sheet-content">
        <header><span className="sheet-brand"><LogoMark />Vacuum in the Void</span><span>{number ?? 'Preview only'}</span></header>
        <div className="sheet-main">
          <p className="sheet-kind">Certificate of completion</p>
          <h2 style={{ '--letters': Math.max(14, [...name].length) } as CSSProperties}>{name}</h2>
          <p className="sheet-course">{course}</p>
          <p>{line}</p>
        </div>
        <footer>
          <div className="sheet-proof">
            <p><span>Issued</span>{issued ? longDate(issued) : 'When you finish the course'}</p>
            <FingerprintLines sha256={sha256} />
            <p><span>SHA-256 fingerprint</span><code>{sha256 ?? 'Made from the text of your certificate'}</code></p>
          </div>
          <figure>{number ? <img src={`/api/certificates/${number}/qr.svg`} alt={`QR code that opens the check of ${number}`} /> : <div className="sheet-no-code">Your QR code</div>}<figcaption>Scan to check</figcaption></figure>
        </footer>
      </div>
    </article>
  )
}

/** A real certificate with what its owner can do with it. */
export function CertificateWithActions({ text }: { text: SheetText & { number: string } }) {
  const [copied, setCopied] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const path = `/verify/${text.number}`
  // The clipboard is only available on https and localhost; the public page can always be opened.
  const copy = () => { void navigator.clipboard?.writeText(window.location.origin + path).then(() => setCopied(true)).catch(() => undefined) }
  function print() {
    // certificateSheet.css prints only the marked certificate, as one full A4 page.
    box.current?.setAttribute('data-print', '')
    window.addEventListener('afterprint', () => box.current?.removeAttribute('data-print'), { once: true })
    window.print()
  }
  return (
    <div className="certificate-held" ref={box}>
      <CertificateSheet text={text} />
      <div className="certificate-actions">
        <button type="button" className="button primary" onClick={print}><Printer size={15} />Print or save as PDF</button>
        <button type="button" className="button secondary" onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Copied' : 'Copy link'}</button>
        <Link className="button secondary" to={path}>Open the public page</Link>
      </div>
    </div>
  )
}
