import { Check, Flag, MailWarning, Paperclip } from 'lucide-react'
import { useState } from 'react'
import { domainChoices, headers, mail, responses } from '../scenarios/phishing'
import type { WorkspaceProps } from './types'

type Tab = 'message' | 'headers' | 'response'

export function PhishingWorkspace({ emit }: WorkspaceProps) {
  const [tab, setTab] = useState<Tab>('message')
  const [flags, setFlags] = useState<string[]>([])
  const [inspected, setInspected] = useState(false)
  const [domain, setDomain] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null)

  function flag(id: string) {
    const header = headers.find(item => item.id === id)!
    setFeedback({ tone: header.bad ? 'ok' : 'warn', text: header.why })
    if (!header.bad || flags.includes(id)) return
    const next = [...flags, id]
    setFlags(next)
    if (headers.filter(item => item.bad).every(item => next.includes(item.id))) emit('phish:headers')
  }

  function pickDomain(id: string) {
    const choice = domainChoices.find(item => item.id === id)!
    setDomain(id)
    setFeedback({ tone: choice.right ? 'ok' : 'warn', text: choice.why })
    if (choice.right) emit('phish:domain')
  }

  function submitResponse() {
    const wrong = responses.find(item => !item.right && chosen.includes(item.id))
    const missing = responses.some(item => item.right && !chosen.includes(item.id))
    if (wrong) { setFeedback({ tone: 'warn', text: wrong.why ?? '' }); return }
    if (missing) { setFeedback({ tone: 'warn', text: 'Good so far, but something is missing. Think of the other mailboxes, and of people who already typed their password.' }); return }
    setFeedback({ tone: 'ok', text: 'Reported, contained and cleaned up. That is the full response.' })
    emit('phish:response')
  }

  const switchTab = (next: Tab) => { setTab(next); setFeedback(null) }

  return (
    <div className="special-workspace phishing-workspace">
      <header><div><MailWarning size={20} /><b>Mail analysis</b></div><span>Isolated viewer · links are disabled</span></header>
      <div className="request-tabs" role="tablist">
        {([['message', 'Message'], ['headers', 'Headers'], ['response', 'Response']] as const).map(([id, label]) => <button type="button" role="tab" aria-selected={tab === id} key={id} className={tab === id ? 'active' : ''} onClick={() => switchTab(id)}>{label}</button>)}
      </div>

      {tab === 'message' && <>
        <article className="mail-view">
          <dl><dt>From</dt><dd>{mail.from}</dd><dt>To</dt><dd>{mail.to}</dd><dt>Subject</dt><dd><b>{mail.subject}</b></dd></dl>
          {mail.body.map(line => <p key={line}>{line}</p>)}
          <button type="button" className="mail-link" aria-expanded={inspected} onClick={() => setInspected(true)}>{mail.linkText}</button>
          <p>{mail.sign}</p>
          <span className="mail-file"><Paperclip size={14} />{mail.attachment}</span>
        </article>
        {inspected ? <div className="ws-card">
          <h4>The text says one address. The link opens another:</h4>
          <code className="mail-target">{mail.linkTarget}</code>
          <p className="ws-muted">Which part shows who really owns this site?</p>
          <div className="ws-actions">{domainChoices.map(item => <button type="button" key={item.id} aria-pressed={domain === item.id} className={`button compact ${domain === item.id ? (item.right ? 'primary' : 'danger-soft') : 'secondary'}`} onClick={() => pickDomain(item.id)}>{item.text}</button>)}</div>
        </div> : <p className="ws-muted">Click the link to inspect it. It will not open.</p>}
      </>}

      {tab === 'headers' && <>
        <p className="ws-muted">Flag every header that shows this mail did not come from NovaTech. {flags.length} of 3 found.</p>
        <table className="ws-table"><thead><tr><th>Header</th><th>Value</th><th><span className="visually-hidden">Flag</span></th></tr></thead><tbody>{headers.map(row => <tr key={row.id} className={flags.includes(row.id) ? 'flagged' : ''}><td>{row.name}</td><td>{row.value}</td><td><button type="button" className={`flag-button ${flags.includes(row.id) ? 'flagged' : ''}`} aria-label={`Flag ${row.name}`} onClick={() => flag(row.id)}>{flags.includes(row.id) ? <Check size={13} /> : <Flag size={13} />}</button></td></tr>)}</tbody></table>
      </>}

      {tab === 'response' && <div className="ws-card">
        <h4>What does the security team do now? Choose all that apply.</h4>
        {responses.map(item => <label className="check-row" key={item.id}><input type="checkbox" checked={chosen.includes(item.id)} onChange={() => setChosen(current => current.includes(item.id) ? current.filter(id => id !== item.id) : [...current, item.id])} />{item.text}</label>)}
        <div className="ws-actions"><button type="button" className="button compact primary" disabled={!chosen.length} onClick={submitResponse}>Carry out response</button></div>
      </div>}

      {feedback && <p className={`ws-feedback ${feedback.tone}`} role="status">{feedback.text}</p>}
    </div>
  )
}
