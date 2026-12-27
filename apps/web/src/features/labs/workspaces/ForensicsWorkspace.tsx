import { Check, FileArchive, FileText, Flag, HardDrive, MemoryStick, Waves } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ACQ_HASH, connections, correctFlags, dnsRows, flagExplanations, httpRows, malfindRows, processes, statements, streams, timelineRows,
} from '@/features/labs/scenarios/forensics'
import { HashProgress } from '@/shared/motion/HashProgress'
import type { WorkspaceProps } from './types'

const HASH_TIME = 1300

type EvidenceFile = 'disk' | 'timeline' | 'notes' | 'memory' | 'pcap'

export function ForensicsWorkspace({ lab, emit }: WorkspaceProps) {
  const files: Array<{ id: EvidenceFile; label: string; icon: ReactNode }> = [
    { id: 'disk', label: 'disk-image.E01', icon: <FileArchive size={16} /> },
    { id: 'timeline', label: 'timeline.csv', icon: <FileText size={16} /> },
    ...(lab.slug === 'memory-forensics' ? [{ id: 'memory' as const, label: 'memory.raw', icon: <MemoryStick size={16} /> }] : []),
    ...(lab.slug === 'network-forensics' ? [{ id: 'pcap' as const, label: 'capture.pcap', icon: <Waves size={16} /> }] : []),
    { id: 'notes', label: 'case-notes.txt', icon: <FileText size={16} /> },
  ]
  const initial: EvidenceFile = lab.slug === 'memory-forensics' ? 'memory' : lab.slug === 'network-forensics' ? 'pcap' : 'disk'
  const [active, setActive] = useState<EvidenceFile>(initial)
  const [hashState, setHashState] = useState<'idle' | 'running' | 'done'>('idle')
  const [flags, setFlags] = useState<string[]>([])
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [plugin, setPlugin] = useState<'pstree' | 'netscan' | 'malfind'>('pstree')
  const [followed, setFollowed] = useState<string | null>(null)
  const hashTimer = useRef<number | null>(null)

  useEffect(() => () => { if (hashTimer.current) window.clearTimeout(hashTimer.current) }, [])

  function open(id: EvidenceFile) { setActive(id); setFeedback(null); emit(`open:${id}`) }

  function verify() {
    setHashState('running')
    hashTimer.current = window.setTimeout(() => { setHashState('done'); emit('verify:disk') }, HASH_TIME)
  }

  function flag(id: string) {
    if (flags.includes(id)) return
    if (correctFlags.has(id)) {
      setFlags(current => [...current, id])
      setFeedback({ tone: 'ok', text: flagExplanations[id] })
      emit(`flag:${id}`)
    } else {
      setFeedback({ tone: 'warn', text: 'That item looks normal. Compare it with the rest of the evidence.' })
    }
  }

  function classify(id: string, kind: string) {
    const next = { ...answers, [id]: kind }
    setAnswers(next)
    if (statements.every(item => next[item.id] === item.kind)) { emit('classify:done'); setFeedback({ tone: 'ok', text: 'All statements classified correctly. Keep conclusions labelled as such in your report.' }) }
  }

  // A plain function, not a component: a component created here would remount on every render and drop keyboard focus.
  const flagButton = (id: string) => (
    <button type="button" className={`flag-button ${flags.includes(id) ? 'flagged' : ''}`} onClick={() => flag(id)} aria-label={`Flag ${id}`}>{flags.includes(id) ? <Check size={13} /> : <Flag size={13} />}</button>
  )

  return (
    <div className="special-workspace forensics-workspace">
      <header><div><HardDrive size={20} /><b>Evidence explorer</b></div><span>Read-only · write-blocked</span></header>
      <div className="evidence-browser">
        <aside>{files.map(item => <button type="button" key={item.id} className={active === item.id ? 'active' : ''} onClick={() => open(item.id)}>{item.icon}{item.label}</button>)}</aside>
        <main>
          {active === 'disk' && <>
            <div className="evidence-meta"><span>Acquisition SHA-256</span><code>{ACQ_HASH}</code><span>Acquired</span><code>2026-11-29 03:10 UTC</code><span>Size</span><code>12.4 GB</code><span>Computed SHA-256</span><code className={hashState === 'done' ? 'hash-match' : ''}>{hashState === 'idle' ? '—' : hashState === 'running' ? <HashProgress duration={HASH_TIME} /> : `${ACQ_HASH} ✓ match`}</code></div>
            <button type="button" className="button compact primary" disabled={hashState !== 'idle'} onClick={verify}>{hashState === 'done' ? 'Integrity verified' : hashState === 'running' ? 'Hashing…' : 'Verify SHA-256'}</button>
            <div className="hex-view"><span>00000000</span> 45 56 46 09 0d 0a ff 00 01 01 00 00 00 68 65 61  EVF......hea<br /><span>00000010</span> 4e 54 46 53 20 20 20 20 00 02 08 00 00 00 00 00  NTFS........<br /><span>00000020</span> 63 61 73 65 2d 30 30 31 00 00 00 00 00 00 00 00  case-001....<br /><span>00000030</span> 62 61 63 6b 75 70 5f 73 76 63 00 01 08 00 00 00  backup_svc..</div>
          </>}

          {active === 'timeline' && <table className="ws-table">
            <caption>File system timeline (UTC). Image acquired 2026-11-29 03:10.</caption>
            <thead><tr><th>Time</th><th>Action</th><th>Path</th><th><span className="visually-hidden">Flag</span></th></tr></thead>
            <tbody>{timelineRows.map(row => <tr key={row.id} className={flags.includes(row.id) ? 'flagged' : ''}><td>{row.time}</td><td>{row.action}</td><td>{row.path}</td><td>{flagButton(row.id)}</td></tr>)}</tbody>
          </table>}

          {active === 'notes' && <div className="classify-list">
            <p className="ws-muted">Classify each statement before it goes into the report.</p>
            {statements.map(item => <div key={item.id} className={`classify-row ${answers[item.id] ? (answers[item.id] === item.kind ? 'right' : 'wrong') : ''}`}><span>{item.text}</span><div>{(['observation', 'conclusion'] as const).map(kind => <button type="button" key={kind} aria-pressed={answers[item.id] === kind} className={answers[item.id] === kind ? 'active' : ''} onClick={() => classify(item.id, kind)}>{kind}</button>)}</div></div>)}
          </div>}

          {active === 'memory' && <>
            <div className="request-tabs">{(['pstree', 'netscan', 'malfind'] as const).map(name => <button type="button" key={name} className={plugin === name ? 'active' : ''} onClick={() => { setPlugin(name); emit(`plugin:${name}`) }}>windows.{name}</button>)}</div>
            {plugin === 'pstree' && <table className="ws-table"><thead><tr><th>PID</th><th>PPID</th><th>Process</th><th>Args</th><th /></tr></thead><tbody>{processes.map((row, index) => <tr key={row.id} className={`arrive ${flags.includes(row.id) ? 'flagged' : ''}`} style={{ animationDelay: `${index * 55}ms` }}><td>{row.pid}</td><td>{row.ppid}</td><td style={{ paddingLeft: `${8 + depth(row.pid) * 12}px` }}>{row.name}</td><td>{row.note}</td><td>{flagButton(row.id)}</td></tr>)}</tbody></table>}
            {plugin === 'netscan' && <table className="ws-table"><thead><tr><th>Local</th><th>Remote</th><th>State</th><th>PID</th><th /></tr></thead><tbody>{connections.map(row => <tr key={row.id} className={flags.includes(row.id) ? 'flagged' : ''}><td>{row.local}</td><td>{row.remote}</td><td>{row.state}</td><td>{row.pid}</td><td>{flagButton(row.id)}</td></tr>)}</tbody></table>}
            {plugin === 'malfind' && <table className="ws-table"><thead><tr><th>PID</th><th>Process</th><th>Address</th><th>Protection</th><th>Header</th><th /></tr></thead><tbody>{malfindRows.map(row => <tr key={row.id} className={flags.includes(row.id) ? 'flagged' : ''}><td>{row.pid}</td><td>{row.process}</td><td>{row.address}</td><td>{row.protection}</td><td>{row.header}</td><td>{flagButton(row.id)}</td></tr>)}</tbody></table>}
          </>}

          {active === 'pcap' && <>
            <h4 className="ws-subhead">Conversations</h4>
            <table className="ws-table"><thead><tr><th>Proto</th><th>Peer</th><th>Bytes</th><th /></tr></thead><tbody>{streams.map(row => <tr key={row.id} className={followed === row.id ? 'selected' : ''}><td>{row.proto}</td><td>{row.peer}</td><td>{row.bytes}</td><td><button type="button" className="link-button" onClick={() => { setFollowed(row.id); emit(`follow:${row.id}`) }}>Follow</button></td></tr>)}</tbody></table>
            {followed && <pre className="ws-code">{streams.find(row => row.id === followed)?.body}</pre>}
            <h4 className="ws-subhead">DNS queries</h4>
            <table className="ws-table"><thead><tr><th>Query</th><th>Answer</th><th /></tr></thead><tbody>{dnsRows.map(row => <tr key={row.id} className={flags.includes(row.id) ? 'flagged' : ''}><td>{row.query}</td><td>{row.answer}</td><td>{flagButton(row.id)}</td></tr>)}</tbody></table>
            <h4 className="ws-subhead">HTTP requests to 198.51.100.77</h4>
            <table className="ws-table"><thead><tr><th>Method</th><th>URI</th><th>Size</th><th>Note</th><th /></tr></thead><tbody>{httpRows.map(row => <tr key={row.id} className={flags.includes(row.id) ? 'flagged' : ''}><td>{row.method}</td><td>{row.uri}</td><td>{row.size}</td><td>{row.note}</td><td>{flagButton(row.id)}</td></tr>)}</tbody></table>
          </>}

          {feedback && <p className={`ws-feedback ${feedback.tone}`} role="status">{feedback.text}</p>}
        </main>
      </div>
    </div>
  )
}

function depth(pid: number): number {
  const proc = processes.find(item => item.pid === pid)
  if (!proc || proc.ppid === 0) return 0
  return 1 + depth(proc.ppid)
}
