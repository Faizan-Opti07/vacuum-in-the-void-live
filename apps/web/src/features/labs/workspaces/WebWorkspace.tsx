import { FileWarning, MonitorPlay, Send, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { findingClasses, fixes, hostOf, IN_SCOPE_HOSTS, route, type SimResponse } from '@/features/labs/scenarios/webTarget'
import type { WorkspaceProps } from './types'

export function WebWorkspace({ lab, emit }: WorkspaceProps) {
  const needsRoe = lab.slug === 'pentest-foundations'
  const [tab, setTab] = useState<'scope' | 'request' | 'findings'>(needsRoe ? 'scope' : 'request')
  const [rules, setRules] = useState([false, false, false])
  const [signed, setSigned] = useState(false)
  const [method, setMethod] = useState('GET')
  const [path, setPath] = useState('/account/profile')
  const [headers, setHeaders] = useState('Host: training.local\nCookie: session=student-7; role=user\nAccept: */*')
  const [response, setResponse] = useState<SimResponse | null>(null)
  const [history, setHistory] = useState<string[]>([])
  const [observed, setObserved] = useState<Set<string>>(new Set())
  const [findingClass, setFindingClass] = useState('access')
  const [fix, setFix] = useState('hide')
  const [reports, setReports] = useState<string[]>([])
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null)

  function send(event: FormEvent) {
    event.preventDefault()
    setFeedback(null)
    if (needsRoe && !signed) { setFeedback({ tone: 'warn', text: 'No signed rules of engagement, no traffic. Complete the Scope tab first.' }); return }
    const host = hostOf(headers)
    if (!IN_SCOPE_HOSTS.includes(host)) {
      setResponse(null)
      setFeedback({ tone: 'warn', text: `Blocked: "${host || 'missing host'}" is outside the authorized scope (training.local, 10.10.24.18).` })
      emit('scope:violation')
      return
    }
    const normalizedPath = path.startsWith('/') ? path : `/${path}`
    const result = route(method, normalizedPath, headers)
    setResponse(result)
    setHistory(current => [`${method} ${normalizedPath} → ${result.status}`, ...current].slice(0, 6))
    emit('send:any')
    emit(`status:${result.status}`)
    result.events.forEach(emit)
    const vulns = result.events.filter(item => item.startsWith('vuln:')).map(item => item.slice(5))
    if (vulns.length) setObserved(current => new Set([...current, ...vulns]))
  }

  function report(event: FormEvent) {
    event.preventDefault()
    const cls = findingClasses.find(item => item.id === findingClass)!
    if (!observed.has(cls.id)) { setFeedback({ tone: 'warn', text: `No evidence yet. Reproduce the ${cls.label.toLowerCase()} in the Request tab before reporting it.` }); return }
    if (fix !== cls.fix) { setFeedback({ tone: 'warn', text: 'That remediation does not remove the root cause. Pick the fix that changes the server behavior.' }); return }
    if (!reports.includes(cls.id)) setReports(current => [...current, cls.id])
    setFeedback({ tone: 'ok', text: `Finding filed: ${cls.label}, with evidence and a root-cause fix.` })
    emit(`report:${cls.id}`)
  }

  return (
    <div className="special-workspace web-workspace">
      <header><div><MonitorPlay size={20} /><b>Request workbench</b></div><span>Safe target · training.local (10.10.24.18)</span></header>
      <div className="request-tabs" role="tablist">
        {needsRoe && <button type="button" role="tab" aria-selected={tab === 'scope'} className={tab === 'scope' ? 'active' : ''} onClick={() => setTab('scope')}>Scope {signed && '✓'}</button>}
        <button type="button" role="tab" aria-selected={tab === 'request'} className={tab === 'request' ? 'active' : ''} onClick={() => setTab('request')}>Request</button>
        <button type="button" role="tab" aria-selected={tab === 'findings'} className={tab === 'findings' ? 'active' : ''} onClick={() => setTab('findings')}>Findings ({reports.length})</button>
      </div>

      {tab === 'scope' && (
        <div className="ws-card roe">
          <h4>Rules of engagement · Training Bank</h4>
          {['Only training.local / 10.10.24.18 is in scope. Everything else is off-limits.', 'No denial of service, no data destruction, no social engineering.', 'Stop and report immediately if you find real personal data.'].map((text, index) => (
            <label key={text}><input type="checkbox" checked={rules[index]} disabled={signed} onChange={() => setRules(current => current.map((value, i) => i === index ? !value : value))} />{text}</label>
          ))}
          <button type="button" className="button compact primary" disabled={!rules.every(Boolean) || signed} onClick={() => { setSigned(true); emit('roe:signed'); setTab('request') }}><ShieldCheck size={14} />{signed ? 'Signed' : 'Sign and start testing'}</button>
        </div>
      )}

      {tab === 'request' && (
        <div className="request-split">
          <form onSubmit={send}>
            <h4>REQUEST</h4>
            <div className="request-line">
              <label><span className="visually-hidden">Method</span><select value={method} onChange={event => setMethod(event.target.value)}>{['GET', 'POST', 'PUT', 'DELETE'].map(item => <option key={item}>{item}</option>)}</select></label>
              <label className="grow"><span className="visually-hidden">Path</span><input value={path} onChange={event => setPath(event.target.value)} spellCheck={false} autoComplete="off" /></label>
              <button type="submit" className="button compact primary"><Send size={14} />Send</button>
            </div>
            <label className="ws-label" htmlFor="req-headers">Headers</label>
            <textarea id="req-headers" value={headers} onChange={event => setHeaders(event.target.value)} rows={4} spellCheck={false} />
            {history.length > 0 && <div className="request-history"><span>History</span>{history.map((item, index) => <code key={`${item}-${index}`}>{item}</code>)}</div>}
          </form>
          <div>
            <h4>RESPONSE</h4>
            {response ? <pre className={`response status-${String(response.status)[0]}xx`}>{`HTTP/1.1 ${response.status} ${response.statusText}\n${response.headers}\n\n${response.body}`}</pre> : <div className="observation-card"><ShieldCheck size={25} /><b>Workspace isolated</b><p>Build a request and press Send. Nothing leaves the simulation.</p></div>}
          </div>
        </div>
      )}

      {tab === 'findings' && (
        <form className="ws-card finding-form" onSubmit={report}>
          <h4><FileWarning size={15} />New finding</h4>
          <label className="ws-label" htmlFor="finding-class">Vulnerability class</label>
          <select id="finding-class" value={findingClass} onChange={event => setFindingClass(event.target.value)}>{findingClasses.map(item => <option key={item.id} value={item.id}>{item.label}{observed.has(item.id) ? ' · evidence captured' : ''}</option>)}</select>
          <label className="ws-label" htmlFor="finding-fix">Remediation</label>
          <select id="finding-fix" value={fix} onChange={event => setFix(event.target.value)}>{fixes.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
          <button type="submit" className="button compact primary">File finding</button>
          {reports.length > 0 && <ul className="finding-list">{reports.map(id => <li key={id}>✓ {findingClasses.find(item => item.id === id)?.label}</li>)}</ul>}
        </form>
      )}

      {feedback && <p className={`ws-feedback ${feedback.tone}`} role="status">{feedback.text}</p>}
    </div>
  )
}
