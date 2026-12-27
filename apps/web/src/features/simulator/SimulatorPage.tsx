import {
  Check, Laptop, Lightbulb, Lock, Monitor, Play, RotateCcw, Shield, ShieldAlert, ShieldCheck, Swords, X,
} from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { PledgeGate } from '@/features/ethics/Pledge'
import {
  ATTACKER_IP, attackSteps, defenseOptions, NO_DEFENSES, runAttackStep, VICTIM_IP,
  type Defenses, type Outcome, type PacketSpec, type VictimStatus,
} from './attack'
import './simulator.css'

const TRAVEL = 1.1
type Mode = 'attack' | 'defend'
interface Packet extends PacketSpec { id: number }
interface TermLine { prompt?: boolean; text: string; tone?: 'ok' | 'error' }
interface LogLine { time: string; text: string; tone?: 'alert' | 'bad' | 'ok' }
interface Replay { stoppedAt: number | null; blockedBy?: string; finished: boolean }

const statusInfo: Record<VictimStatus, { label: string; tone: string }> = {
  healthy: { label: 'Safe', tone: 'safe' },
  scanned: { label: 'Being scanned', tone: 'warn' },
  compromised: { label: 'Hacked', tone: 'danger' },
  stolen: { label: 'Data stolen', tone: 'danger' },
  protected: { label: 'Attack blocked', tone: 'safe' },
}

function durationOf(packets: PacketSpec[]) {
  return (Math.max(0, ...packets.map(packet => packet.delay)) + TRAVEL + 0.25) * 1000
}

function PacketDot({ packet }: { packet: Packet }) {
  const style = { '--delay': `${packet.delay}s`, '--travel': `${TRAVEL}s` } as CSSProperties
  const motion = packet.blocked ? 'blocked' : packet.dir
  return <span className={`as-packet as-${motion} as-kind-${packet.kind}`} style={style}>{packet.label && <em>{packet.label}</em>}</span>
}

function Wire({ packets, runKey, firewallOn }: { packets: Packet[]; runKey: number; firewallOn: boolean }) {
  return (
    <div className="as-network" aria-hidden="true">
      <div className="as-wire" key={runKey}>{packets.map(packet => <PacketDot key={packet.id} packet={packet} />)}</div>
      <div className={`as-firewall ${firewallOn ? 'on' : ''}`}>
        {firewallOn ? <ShieldCheck size={22} /> : <Shield size={22} />}
        <b>Firewall</b>
        <small>{firewallOn ? 'Port 21 blocked' : 'No rules'}</small>
      </div>
      <div className="as-legend"><span><i className="as-kind-probe" />probe</span><span><i className="as-kind-exploit" />attack</span><span><i className="as-kind-data" />stolen data</span></div>
    </div>
  )
}

interface AttackerProps { lines: TermLine[]; disabled: boolean; onCommand: (value: string) => void }

function AttackerPc({ lines, disabled, onCommand }: AttackerProps) {
  const [input, setInput] = useState('')
  const outputRef = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = outputRef.current; if (el) el.scrollTop = el.scrollHeight }, [lines])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!input.trim() || disabled) return
    onCommand(input.trim())
    setInput('')
  }

  return (
    <article className="as-pc as-attacker">
      <div className="as-monitor">
        <div className="as-screen as-terminal always-dark">
          <div className="as-term-out" ref={outputRef} aria-live="polite">
            {lines.map((line, index) => <pre key={index} className={line.prompt ? 'as-prompt-line' : line.tone ? `as-${line.tone}` : ''}>{line.prompt ? `root@kali:~# ${line.text}` : line.text}</pre>)}
          </div>
          <form onSubmit={submit}>
            <label className="visually-hidden" htmlFor="attack-cmd">Attacker command</label>
            <span>root@kali:~#</span>
            <input id="attack-cmd" value={input} disabled={disabled} onChange={event => setInput(event.target.value)} placeholder={disabled ? '' : 'type a command'} autoComplete="off" spellCheck={false} />
          </form>
        </div>
      </div>
      <div className="as-stand" />
      <footer><Laptop size={18} /><div><b>Attacker laptop</b><small>Kali Linux · {ATTACKER_IP}</small></div><span className="as-pill danger">Red team</span></footer>
    </article>
  )
}

function VictimPc({ log, status }: { log: LogLine[]; status: VictimStatus }) {
  const info = statusInfo[status]
  const hacked = status === 'compromised' || status === 'stolen'
  return (
    <article className={`as-pc as-victim ${hacked ? 'hacked' : ''}`}>
      <div className="as-monitor">
        <div className="as-screen as-activity">
          <header>{hacked ? <ShieldAlert size={16} /> : <ShieldCheck size={16} />}<b>What this PC sees</b></header>
          {log.length ? <ul>{log.map((line, index) => <li key={index} className={line.tone ? `as-log-${line.tone}` : ''}><time>{line.time}</time>{line.text}</li>)}</ul> : <p>Nothing unusual. Just a normal workday.</p>}
        </div>
      </div>
      <div className="as-stand" />
      <footer><Monitor size={18} /><div><b>Ali’s office PC</b><small>Ubuntu · {VICTIM_IP}</small></div><span className={`as-pill ${info.tone}`}>{info.label}</span></footer>
    </article>
  )
}

const welcome: TermLine[] = [{ text: `Lab target: ${VICTIM_IP} (Ali’s office PC). Type "help" or press the step buttons.`, tone: 'ok' }]
const defendWelcome: TermLine[] = [{ text: 'Defender mode. Pick your defenses, then replay the same attack.', tone: 'ok' }]

export function SimulatorPage() {
  return <PledgeGate><Simulator /></PledgeGate>
}

function Simulator() {
  const [mode, setMode] = useState<Mode>('attack')
  const [done, setDone] = useState(0)
  const [defenses, setDefenses] = useState<Defenses>(NO_DEFENSES)
  const [packets, setPackets] = useState<Packet[]>([])
  const [runKey, setRunKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [term, setTerm] = useState<TermLine[]>(welcome)
  const [log, setLog] = useState<LogLine[]>([])
  const [status, setStatus] = useState<VictimStatus>('healthy')
  const [last, setLast] = useState<{ step: number; outcome: Outcome } | null>(null)
  const [replay, setReplay] = useState<Replay | null>(null)
  const timers = useRef<number[]>([])
  const packetId = useRef(0)
  const clock = useRef(0)

  useEffect(() => { document.title = 'Attack Simulator · Vacuum in the Void' }, [])
  useEffect(() => () => timers.current.forEach(id => window.clearTimeout(id)), [])

  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const say = (...lines: TermLine[]) => setTerm(current => [...current, ...lines])
  const stamp = () => {
    clock.current += 4
    const total = 14 * 3600 + 2 * 60 + clock.current
    return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60].map(n => String(n).padStart(2, '0')).join(':')
  }

  function resetScene(lines: TermLine[] = welcome) {
    timers.current.forEach(id => window.clearTimeout(id))
    timers.current = []
    clock.current = 0
    setPackets([]); setBusy(false); setTerm(lines); setLog([]); setStatus('healthy'); setLast(null); setReplay(null)
  }

  /** Animate packets between the PCs, then reveal the results. */
  function animate(step: number, outcome: Outcome, after?: () => void) {
    setBusy(true)
    setPackets(outcome.packets.map(packet => ({ ...packet, id: packetId.current++ })))
    setRunKey(value => value + 1)
    later(() => {
      say({ text: outcome.output, tone: outcome.ok ? undefined : 'error' })
      setLog(current => [...current, ...outcome.victim.map(note => ({ ...note, time: stamp() }))])
      if (outcome.status) setStatus(outcome.status)
      if (!outcome.ok) setStatus('protected')
      setLast({ step, outcome })
      setBusy(false)
      after?.()
    }, durationOf(outcome.packets))
  }

  function attack(step: number) {
    if (busy) return
    if (step > done) {
      say({ text: `Not yet. First do step ${done + 1}: ${attackSteps[done].title} (${attackSteps[done].command})`, tone: 'error' })
      return
    }
    say({ prompt: true, text: attackSteps[step].command })
    animate(step, runAttackStep(step, NO_DEFENSES), () => setDone(value => Math.max(value, step + 1)))
  }

  function typed(value: string) {
    const command = value.toLowerCase()
    if (command === 'clear') { setTerm([]); return }
    if (command === 'help') {
      say({ prompt: true, text: value }, { text: attackSteps.map((step, index) => `${index + 1}. ${step.command.padEnd(28)} ${step.title}`).join('\n') })
      return
    }
    const ips = value.match(/\d{1,3}(\.\d{1,3}){3}/g) ?? []
    if (ips.some(ip => ip !== VICTIM_IP)) {
      say({ prompt: true, text: value }, { text: `Refused: only ${VICTIM_IP} is your lab target. Attacking other machines without permission is illegal.`, tone: 'error' })
      return
    }
    const step = attackSteps.findIndex(item => item.match.test(command))
    if (step < 0) { say({ prompt: true, text: value }, { text: `${value.split(' ')[0]}: command not found. Type "help".`, tone: 'error' }); return }
    attack(step)
  }

  function switchMode(next: Mode) {
    if (next === mode) return
    setMode(next)
    resetScene(next === 'attack' ? welcome : defendWelcome)
    if (next === 'attack') setDone(0)
  }

  function startReplay() {
    if (locked) return
    resetScene([{ text: 'Replaying the same attack against your defenses…', tone: 'ok' }])
    setReplay({ stoppedAt: null, finished: false })
    const play = (step: number) => {
      if (step >= attackSteps.length) { setReplay({ stoppedAt: null, finished: true }); return }
      say({ prompt: true, text: attackSteps[step].command })
      const outcome = runAttackStep(step, defenses)
      animate(step, outcome, () => {
        if (!outcome.ok) setReplay({ stoppedAt: step, blockedBy: outcome.blockedBy, finished: true })
        else later(() => play(step + 1), 450)
      })
    }
    later(() => play(0), 300)
  }

  // A replay pauses between steps; the controls must stay locked until it is over.
  const locked = busy || (replay !== null && !replay.finished)
  const alerts = log.filter(line => line.tone === 'alert').length
  const reached = replay ? (replay.finished ? (replay.stoppedAt ?? attackSteps.length) : (last ? last.step + 1 : 0)) : 0
  const attackFinished = mode === 'attack' && done === attackSteps.length

  function stepState(index: number) {
    if (mode === 'attack') return index < done ? 'done' : index === done ? 'current' : 'locked'
    if (!replay) return 'idle'
    if (replay.finished && replay.stoppedAt === index) return 'stopped'
    return index < reached ? 'done' : 'idle'
  }

  const lastStep = last ? attackSteps[last.step] : null

  return (
    <main className="attack-page">
      <header className="as-header">
        <div>
          <span className="eyebrow">ATTACK SIMULATOR</span>
          <h1>Watch a hack happen, then stop it.</h1>
          <p>One laptop attacks another PC on the same network. Every packet is drawn on screen and nothing leaves your browser.</p>
        </div>
        <div className="as-modes" role="tablist" aria-label="Simulator mode">
          <button type="button" role="tab" aria-selected={mode === 'attack'} className={mode === 'attack' ? 'active attack' : ''} onClick={() => switchMode('attack')}><Swords size={16} /><span><b>1 · Attack</b><small>Be the hacker</small></span></button>
          <button type="button" role="tab" aria-selected={mode === 'defend'} className={mode === 'defend' ? 'active defend' : ''} onClick={() => switchMode('defend')}><ShieldCheck size={16} /><span><b>2 · Defend</b><small>Protect the PC</small></span></button>
        </div>
      </header>

      <div className="as-layout">
        <aside className="as-side">
          {mode === 'defend' && (
            <section className="as-card as-defenses">
              <h2>Your defenses</h2>
              <p className="as-muted">Turn on one or more, then replay the attack to see what happens.</p>
              {defenseOptions.map(option => (
                <label key={option.id} className={`as-toggle ${defenses[option.id] ? 'on' : ''}`}>
                  <input type="checkbox" checked={defenses[option.id]} disabled={locked} onChange={() => setDefenses(current => ({ ...current, [option.id]: !current[option.id] }))} />
                  <span className="as-switch" aria-hidden="true" />
                  <span><b>{option.title}</b><small>{option.plain}</small><em>{option.stops}</em></span>
                </label>
              ))}
              <button type="button" className="button primary full" disabled={locked} onClick={startReplay}><Play size={14} fill="currentColor" />{replay ? 'Replay again' : 'Replay the attack'}</button>
            </section>
          )}

          <section className="as-card as-steps">
            <h2>{mode === 'attack' ? 'The attack, step by step' : 'Attack progress'}</h2>
            <ol>
              {attackSteps.map((step, index) => {
                const state = stepState(index)
                return (
                  <li key={step.title} className={`as-step ${state}`}>
                    <span className="as-step-num">{state === 'done' ? <Check size={14} /> : state === 'stopped' ? <X size={14} /> : state === 'locked' ? <Lock size={12} /> : index + 1}</span>
                    <div>
                      <b>{step.title}</b>
                      <p>{step.plain}</p>
                      <code>{step.command}</code>
                      {mode === 'attack' && state !== 'locked' && <button type="button" className={`button compact ${state === 'current' ? 'primary' : 'secondary'}`} disabled={locked} onClick={() => attack(index)}><Play size={12} fill="currentColor" />{state === 'done' ? 'Run again' : 'Run this step'}</button>}
                    </div>
                  </li>
                )
              })}
            </ol>
          </section>
        </aside>

        <section className="as-main">
          <div className="as-stage">
            <AttackerPc lines={term} disabled={locked || mode === 'defend'} onCommand={typed} />
            <Wire packets={packets} runKey={runKey} firewallOn={mode === 'defend' && defenses.firewall} />
            <VictimPc log={log} status={status} />
          </div>

          {attackFinished && (
            <article className="as-card as-banner danger">
              <Swords size={26} />
              <div><h2>The attack worked.</h2><p>In six steps the attacker found the PC, spotted old software, broke in as root and stole a file. Real attacks like this take minutes.</p></div>
              <button type="button" className="button primary" onClick={() => switchMode('defend')}><ShieldCheck size={15} />Now defend this PC</button>
            </article>
          )}

          {mode === 'defend' && replay?.finished && (
            <article className={`as-card as-banner ${replay.stoppedAt === null ? 'danger' : 'safe'}`}>
              {replay.stoppedAt === null ? <ShieldAlert size={26} /> : <ShieldCheck size={26} />}
              <div>
                <h2>{replay.stoppedAt === null ? (alerts ? 'You saw it, but did not stop it.' : 'The attack still worked.') : `Blocked at step ${replay.stoppedAt + 1}: ${attackSteps[replay.stoppedAt].title}`}</h2>
                <p>{replay.stoppedAt === null
                  ? (alerts ? `Intrusion detection raised ${alerts} alert${alerts > 1 ? 's' : ''}, but alerts alone do not block anything. Add a patch or a firewall rule.` : 'No defense was in the way. Turn on a defense on the left and replay.')
                  : `Your ${replay.blockedBy === 'Firewall' ? 'firewall rule' : 'software update'} stopped the attacker. Ali’s files are safe.${alerts ? ` You also got ${alerts} alert${alerts > 1 ? 's' : ''} from intrusion detection.` : ''}`}</p>
              </div>
            </article>
          )}

          <article className="as-card as-explain">
            <Lightbulb size={20} />
            {lastStep && last ? (
              <div>
                <h2>What just happened · step {last.step + 1}</h2>
                <p>{last.outcome.ok ? lastStep.happened : `The attacker tried "${lastStep.command}" and failed. ${last.outcome.blockedBy === 'Firewall' ? 'The firewall dropped the packets before they reached the PC.' : 'The updated software no longer has the backdoor.'}`}</p>
                <p className="as-defend-tip"><ShieldCheck size={14} /><span>{last.outcome.ok
                  ? <><b>How defenders stop this:</b> {lastStep.defend}</>
                  : <><b>Defense that worked:</b> {last.outcome.blockedBy === 'Firewall' ? 'a firewall rule that drops outside traffic to port 21.' : 'updating the vulnerable software, so the backdoor no longer exists.'}</>}</span></p>
              </div>
            ) : (
              <div>
                <h2>How to use this</h2>
                <p>{mode === 'attack' ? 'Press “Run this step” on step 1, or type the command into the attacker laptop. Watch the dots travel along the cable: green dots are questions, red dots are attacks, orange dots are stolen data.' : 'Choose defenses on the left and press “Replay the attack”. The same six steps run automatically against your setup.'}</p>
              </div>
            )}
          </article>

          <button type="button" className="as-reset" onClick={() => { resetScene(mode === 'attack' ? welcome : defendWelcome); if (mode === 'attack') setDone(0) }} disabled={locked}><RotateCcw size={14} />Start over</button>
        </section>
      </div>
    </main>
  )
}
