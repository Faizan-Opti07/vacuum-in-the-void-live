import { Ban, Camera, FileCheck2, MailCheck, Scale, ShieldCheck, UserRoundCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { photos, photoUrl } from '@/features/labs/photos'
import './ethics.css'

export function EthicsPage() {
  return (
    <main className="page ethics-page">
      <header className="page-heading"><div><h1>Rules and ethics</h1><p>What separates a security professional from an attacker is permission.</p></div></header>

      <div className="ethics-grid">
        <section className="panel ethics-allowed"><h2><ShieldCheck size={19} />You may</h2><ul><li>Practise anything inside this site. Every target is simulated.</li><li>Test computers and apps that belong to you.</li><li>Test someone else’s system when you have written permission that names the targets, the dates and the limits.</li><li>Join official bug bounty programmes and follow their rules.</li></ul></section>
        <section className="panel ethics-forbidden"><h2><Ban size={19} />You may not</h2><ul><li>Scan, probe or log in to a system without permission, even “just to look”.</li><li>Use a password, token or file you were not given.</li><li>Copy, publish or sell personal data.</li><li>Run malware outside an isolated lab.</li></ul></section>
      </div>

      <section className="panel ethics-section">
        <h2><MailCheck size={19} />Found a real weakness? Do this</h2>
        <ol><li><b>Stop.</b> Do not go deeper, and do not download data as proof.</li><li><b>Write it down.</b> The address, the time, what you did and what you saw.</li><li><b>Tell the owner privately.</b> Look for a security contact or a <code>/.well-known/security.txt</code> file. If nobody answers, ask your national CERT for help.</li><li><b>Give them time.</b> Ninety days is common. Do not ask for money unless they offer a reward programme.</li></ol>
      </section>

      <div className="ethics-grid">
        <section className="panel ethics-section">
          <h2><Scale size={19} />The law</h2>
          <p>Unauthorised access is an offence almost everywhere. Examples:</p>
          <ul><li>Pakistan: Prevention of Electronic Crimes Act 2016</li><li>United Kingdom: Computer Misuse Act 1990</li><li>United States: Computer Fraud and Abuse Act</li><li>European Union: Directive 2013/40/EU, through national laws</li></ul>
          <p className="ethics-small">This page is a summary for students and not legal advice.</p>
        </section>
        <section className="panel ethics-section">
          <h2><FileCheck2 size={19} />How these labs are built</h2>
          <ul><li>Nothing leaves your browser. No command reaches a real machine.</li><li>There is no working malware here, only text that describes what it did.</li><li>Addresses and domains come from ranges reserved for private networks and documentation, so no real system is ever named as a target.</li><li>Companies and people are invented.</li></ul>
        </section>
      </div>

      <section className="panel ethics-section">
        <h2><UserRoundCheck size={19} />Your data</h2>
        <p>As a guest, your progress stays in this browser. With an account, the server stores your username, email, a scrambled version of your password, your progress, your notes in the lab guides and the day you agreed to these rules. You are not on the leaderboard unless you switch it on, and you can delete everything on your <Link to="/account">account page</Link>.</p>
      </section>

      <section className="panel ethics-section">
        <h2><Camera size={19} />Photos</h2>
        <p>These photos may be used freely. Thank you to the people who share them. It does not mean that they know or support this site.</p>
        <ul className="photo-credits">{Object.values(photos).map(photo => <li key={photo.file}><img src={photoUrl(photo)} alt="" width={960} height={540} loading="lazy" decoding="async" /><a href={photo.source} target="_blank" rel="noreferrer">{photo.shows}</a><small>{photo.by} · {photo.licence}</small></li>)}</ul>
      </section>
    </main>
  )
}
