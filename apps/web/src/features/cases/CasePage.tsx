import { ArrowLeft, ArrowRight, Check, Clock3, Pin, Search } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { RekoFigure } from '@/features/reko/RekoFigure'
import { Link, useParams } from 'react-router-dom'
import xp from '@vacuum/shared/xp.json'
import { caseProgress, saveCaseProgress } from '@/features/progress/progressStore'
import { Burst } from '@/shared/motion/Burst'
import { CountUp } from '@/shared/motion/CountUp'
import { findCase, isCaseAnswer, type Case, type CaseEvent } from './cases'
import './cases.css'

export function CasePage() {
  const { caseId } = useParams()
  const current = findCase(caseId)
  if (!current) return <main className="page not-found"><h1>Case not found</h1><p>This case does not exist or has moved.</p><Link className="button primary" to="/cases">All cases</Link></main>
  return <Investigation key={current.id} current={current} />
}

/** Every word must match. "host:web-01" checks the host column only. */
function matches(event: CaseEvent, query: string) {
  const text = `${event.time} ${event.host} ${event.source} ${event.text}`.toLowerCase()
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(word => word.startsWith('host:') ? event.host.includes(word.slice(5)) : text.includes(word))
}

function Elapsed() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const started = Date.now()
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return <b>{String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}</b>
}

function Investigation({ current }: { current: Case }) {
  const { events, questions, chart } = current
  const [saved] = useState(() => caseProgress(current.id))
  const [pinned, setPinned] = useState<number[]>([])
  const [query, setQuery] = useState('')
  const [answers, setAnswers] = useState<Record<string, string>>(() => Object.fromEntries(questions.filter(item => saved?.solved.includes(item.id)).map(item => [item.id, item.answer])))
  const [checked, setChecked] = useState<Record<string, boolean>>(() => Object.fromEntries((saved?.solved ?? []).map(id => [id, true])))
  const [justSolved, setJustSolved] = useState(false)
  const visible = useMemo(() => events.map((event, index) => ({ event, index })).filter(row => matches(row.event, query)), [events, query])
  const solved = questions.filter(item => checked[item.id]).length
  const closed = solved === questions.length
  const togglePin = (index: number) => setPinned(value => value.includes(index) ? value.filter(item => item !== index) : [...value, index].sort((a, b) => a - b))

  useEffect(() => { document.title = `${current.title} · Vacuum in the Void` }, [current.title])

  function checkAnswers(event: FormEvent) {
    event.preventDefault()
    const next = Object.fromEntries(questions.filter(item => answers[item.id]?.trim()).map(item => [item.id, isCaseAnswer(item, answers[item.id])]))
    setChecked(next)
    const right = questions.filter(item => next[item.id]).map(item => item.id)
    const done = right.length === questions.length
    if (done && !saved?.done) setJustSolved(true)
    if (right.length) saveCaseProgress(current.id, right, done)
  }

  return (
    <main className="cases-page">
      <header className="case-header">
        <Link className="back-link" to="/cases"><ArrowLeft size={16} />Cases</Link>
        <div><span className="badge danger">CASE {current.number}</span><h1>{current.title}</h1><p>{current.summary}</p></div>
        <div className="case-timer"><Clock3 size={17} aria-hidden="true" /><div><small>ON THE CASE</small><Elapsed /></div></div>
      </header>

      {closed && (
        <section className="attack-path" aria-label="How the attack happened">
          {justSolved && <Burst />}
          <div className="attack-path-head"><div><b>Case solved{justSolved && <> · +<CountUp value={xp.cases[current.id as keyof typeof xp.cases]} /> XP</>}</b><p>{current.closing}</p></div><Link className="button primary" to={current.next.to}>{current.next.label}<ArrowRight size={15} aria-hidden="true" /></Link></div>
          <ol>{current.path.map((stop, index) => <li key={stop.label} style={{ animationDelay: `${index * 380}ms` }}><i /><b>{stop.label}</b><small>{stop.detail}</small></li>)}</ol>
        </section>
      )}

      <div className="case-workspace">
        <aside className="alerts-panel" aria-label="SIEM alerts"><header><h2>Alerts</h2><span>{current.alerts.length} open</span></header>{current.alerts.map((alert, index) => <article className="alert-row" style={{ animationDelay: `${index * 90}ms` }} key={`${alert.time}-${alert.title}`}><div><span className={`severity ${alert.severity}`}>{alert.severity}</span><time>{alert.time}</time></div><h3>{alert.title}</h3><p>{alert.detail}</p></article>)}</aside>
        <section className="event-workspace" aria-label="Security event investigation">
          <div className="event-search" role="search"><label className="visually-hidden" htmlFor="event-query">Search security events</label><div><Search size={16} aria-hidden="true" /><input id="event-query" value={query} onChange={event => setQuery(event.target.value)} placeholder={`Filter events, e.g. host:${events[0].host}`} autoComplete="off" spellCheck={false} /></div>{query && <button className="button secondary compact" type="button" onClick={() => setQuery('')}>Clear</button>}</div>
          <div className="event-chart" role="img" aria-label={`${chart.total} ${chart.label}, with a peak around the time of the attack`}><header><div><b>{chart.total}</b> {chart.label}</div></header><div className="histogram" aria-hidden="true">{chart.bars.map((height, index) => <i key={index} className={chart.peaks.includes(index) ? 'critical' : chart.spikes.includes(index) ? 'warning' : ''} style={{ height: `${height}%`, animationDelay: `${index * 9}ms` }} />)}</div><footer>{chart.axis.map(label => <span key={label}>{label}</span>)}</footer></div>
          <p className="event-count" role="status">{visible.length} of {events.length} key events. Click one to pin it as evidence.</p>
          <div className="events-table"><header><span /><span>TIME</span><span>HOST</span><span>SOURCE IP</span><span>EVENT</span></header>{visible.map(({ event, index }) => <button type="button" className={`event-row ${event.danger ? 'danger' : ''}`} key={index} aria-pressed={pinned.includes(index)} onClick={() => togglePin(index)}><Pin size={13} className={pinned.includes(index) ? 'pinned' : ''} aria-hidden="true" /><time>{event.time}</time><span>{event.host}</span><code>{event.source}</code><span>{event.text}</span></button>)}{!visible.length && <p className="event-empty">No events match “{query}”.</p>}</div>
        </section>
        <aside className="case-notes">
          <form onSubmit={checkAnswers}>
            <section>
              <header><h2>Case questions</h2><span>{solved}/{questions.length}</span></header>
              {questions.map((item, index) => {
                const state = checked[item.id]
                return (
                  <div className={`case-question ${state === true ? 'correct' : state === false ? 'wrong' : ''}`} key={item.id}>
                    <label htmlFor={`case-${item.id}`}>{index + 1}. {item.label}</label>
                    <div><input id={`case-${item.id}`} value={answers[item.id] ?? ''} readOnly={state === true} placeholder={item.placeholder} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={event => { setAnswers(value => ({ ...value, [item.id]: event.target.value })); setChecked(({ [item.id]: _stale, ...rest }) => rest) }} />{state && <Check size={15} aria-label="Correct" />}</div>
                    {state === false && <small role="alert">Not quite. {item.hint}</small>}
                  </div>
                )
              })}
            </section>
            {!closed && <button className="button primary full" type="submit" disabled={!questions.some(item => answers[item.id]?.trim() && !checked[item.id])}>Check answers</button>}
          </form>
          <section><header><h2>Evidence</h2><span>{pinned.length} pinned</span></header>{pinned.length ? pinned.map(index => <div className="evidence" key={index}><Pin size={12} aria-hidden="true" /><time>{events[index].time}</time><span>{events[index].text}</span></div>) : <p className="case-hint">Pinned events collect here.</p>}</section>
          <section className="mentor-note"><header><h2><RekoFigure face /> REKo</h2></header><p>{current.mentor}</p></section>
        </aside>
      </div>
    </main>
  )
}
