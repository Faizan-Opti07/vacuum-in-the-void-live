import { Pin, Search, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { containment, detectionRule, goodContainment, hypotheses, socEvents as events, type Severity, type SocEvent } from '@/features/labs/scenarios/soc'
import type { WorkspaceProps } from './types'

export function SocWorkspace({ lab, emit }: WorkspaceProps) {
  const [severity, setSeverity] = useState<'ALL' | Severity>('ALL')
  const [host, setHost] = useState('ALL')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string[]>([])
  const [message, setMessage] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null)
  const [hypothesis, setHypothesis] = useState('')
  const [actions, setActions] = useState<string[]>([])
  const [detection, setDetection] = useState(false)

  const hosts = useMemo(() => ['ALL', ...Array.from(new Set(events.map(event => event.host)))], [])
  const visible = useMemo(() => filterEvents(severity, host, query), [severity, host, query])
  const selected = events.find(event => event.id === selectedId) ?? null
  const showHunt = lab.slug === 'threat-hunting'
  const showContain = lab.slug === 'incident-response'

  function filterEvents(sev: string, h: string, q: string) {
    const needle = q.trim().toLowerCase()
    return events.filter(event => (sev === 'ALL' || event.severity === sev) && (h === 'ALL' || event.host === h) && (!needle || `${event.message} ${event.detail} ${event.host}`.toLowerCase().includes(needle)))
  }

  function changeQuery(value: string) {
    setQuery(value)
    const needle = value.trim().toLowerCase()
    if (needle && filterEvents(severity, host, value).length) emit(`search:${needle}`)
  }

  function togglePin(event: SocEvent) {
    const next = pinned.includes(event.id) ? pinned.filter(id => id !== event.id) : [...pinned, event.id]
    setPinned(next)
    if (!pinned.includes(event.id) && !event.story) setMessage({ tone: 'warn', text: `“${event.message}” is routine activity. It does not help explain the intrusion.` })
    else setMessage(null)
    const storyCount = next.filter(id => events.find(item => item.id === id)?.story).length
    for (let count = 1; count <= storyCount; count += 1) emit(`pin:${count}`)
  }

  function judge(verdict: SocEvent['verdict']) {
    if (!selected) return
    if (verdict === selected.verdict) {
      setMessage({ tone: 'ok', text: `Correct: ${selected.message} is ${verdict.replace('-', ' ')}.` })
      if (selected.severity === 'CRITICAL') emit(`verdict:${verdict}`)
      emit(`verdict:${selected.id}`)
    } else {
      setMessage({ tone: 'warn', text: `Look again at the detail line. ${selected.story ? 'This event fits the attack chain.' : 'This matches normal, expected activity.'}` })
    }
  }

  function contain(id: string) {
    if (actions.includes(id)) return
    setActions(current => [...current, id])
    const action = containment.find(item => item.id === id)
    setMessage({ tone: goodContainment.has(id) ? 'ok' : 'warn', text: action?.feedback ?? '' })
    if (goodContainment.has(id)) emit(`contain:${id}`)
  }

  const histogram = [20, 18, 23, 15, 28, 21, 18, 27, 19, 35, 24, 22, 60, 42, 28, 75, 90, 47, 31, 24]

  return (
    <div className="special-workspace soc-workspace">
      <header><div><ShieldCheck size={20} /><b>Investigation queue</b></div><span>{visible.length} of {events.length} events · {pinned.length} pinned</span></header>

      {showHunt && (
        <fieldset className="ws-card hunt-hypothesis">
          <legend>Hunting hypothesis</legend>
          {hypotheses.map(item => (
            <label key={item.id} className={hypothesis === item.id ? 'selected' : ''}>
              <input type="radio" name="hypothesis" value={item.id} checked={hypothesis === item.id} onChange={() => { setHypothesis(item.id); if (item.id === 'good') { emit('hypothesis:set'); setMessage({ tone: 'ok', text: 'Testable: it names a behavior, a parent process and where to look.' }) } else setMessage({ tone: 'warn', text: 'Not testable. A good hypothesis names an observable behavior you can confirm or rule out.' }) }} />
              {item.text}
            </label>
          ))}
        </fieldset>
      )}

      <div className="soc-chart" aria-label="Security events over time">{histogram.map((height, index) => <i key={index} className={height > 70 ? 'critical' : height > 50 ? 'warning' : ''} style={{ height: `${height}%`, animationDelay: `${index * 25}ms` }} />)}</div>

      <div className="soc-filters">
        <label className="ws-search"><Search size={14} aria-hidden="true" /><span className="visually-hidden">Search events</span><input value={query} onChange={event => changeQuery(event.target.value)} placeholder="Search message, detail, host…" /></label>
        <label><span className="visually-hidden">Severity</span><select value={severity} onChange={event => { const value = event.target.value as 'ALL' | Severity; setSeverity(value); emit(`filter:severity:${value}`) }}>{['ALL', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map(item => <option key={item} value={item}>{item === 'ALL' ? 'All severities' : item}</option>)}</select></label>
        <label><span className="visually-hidden">Host</span><select value={host} onChange={event => { setHost(event.target.value); emit(`filter:host:${event.target.value}`) }}>{hosts.map(item => <option key={item} value={item}>{item === 'ALL' ? 'All hosts' : item}</option>)}</select></label>
      </div>

      <div className="soc-log-head"><span>TIME</span><span>HOST</span><span>SEVERITY</span><span>EVENT</span><span /></div>
      <div className="soc-log-list">
        {visible.map((event, index) => (
          <div style={{ animationDelay: `${Math.min(index, 14) * 70}ms` }} className={`soc-log ${selectedId === event.id ? 'selected' : ''}`} key={event.id}>
            <button type="button" className="soc-log-main" onClick={() => { setSelectedId(event.id); setMessage(null); emit(`inspect:${event.id}`) }}>
              <time>{event.time}</time><span>{event.host}</span><b className={`sev-${event.severity.toLowerCase()}`}>{event.severity}</b><span>{event.message}</span>
            </button>
            <button type="button" className={`pin-button ${pinned.includes(event.id) ? 'pinned' : ''}`} aria-pressed={pinned.includes(event.id)} aria-label={`${pinned.includes(event.id) ? 'Unpin' : 'Pin'} ${event.message}`} onClick={() => togglePin(event)}><Pin size={14} /></button>
          </div>
        ))}
        {!visible.length && <p className="ws-empty">No events match these filters.</p>}
      </div>

      {selected && (
        <section className="ws-card soc-detail" aria-label="Event detail">
          <header><b>{selected.message}</b><button type="button" className="icon-button" aria-label="Close detail" onClick={() => setSelectedId(null)}><X size={14} /></button></header>
          <code>{selected.detail}</code>
          <div className="ws-actions">
            <button type="button" className="button compact danger-soft" onClick={() => judge('true-positive')}><ShieldAlert size={14} />True positive</button>
            <button type="button" className="button compact secondary" onClick={() => judge('false-positive')}>False positive</button>
            <button type="button" className="button compact secondary" onClick={() => judge('benign')}>Benign</button>
            {showHunt && selected.id === 'e5' && <button type="button" className="button compact primary" onClick={() => { setDetection(true); emit('detection:created') }}>Create detection</button>}
          </div>
          {detection && selected.id === 'e5' && <pre className="ws-code">{detectionRule}</pre>}
        </section>
      )}

      {showContain && (
        <section className="ws-card" aria-label="Containment actions">
          <h4>Containment</h4>
          <div className="ws-actions">{containment.map(item => <button type="button" key={item.id} className={`button compact ${actions.includes(item.id) ? (goodContainment.has(item.id) ? 'primary' : 'danger-soft') : 'secondary'}`} onClick={() => contain(item.id)}>{item.label}</button>)}</div>
        </section>
      )}

      {pinned.length > 0 && (
        <section className="ws-card" aria-label="Case timeline">
          <h4>Case timeline</h4>
          <ol className="case-timeline">{[...pinned].map(id => events.find(event => event.id === id)!).sort((a, b) => a.time.localeCompare(b.time)).map(event => <li key={event.id} className={event.story ? '' : 'noise'}><time>{event.time}</time>{event.message}</li>)}</ol>
        </section>
      )}

      {message && <p className={`ws-feedback ${message.tone}`} role="status">{message.text}</p>}
    </div>
  )
}
