import { ArrowDown, ArrowUp, Ban, BrickWall, Check, CircleHelp, Database, Globe, Monitor, Pause, Play, Plus, Server, ShieldCheck, ShoppingCart, Skull, Trash2, UserCog, Waves } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { decide, packetAt, readAddress, readPort, wallIsRight, wallNodes, type NodeId, type Packet, type Verdict, type Wall } from '@/features/labs/scenarios/liveWall'
import { LabShell } from '@/features/labs/terminal/LabShell'
import { createLiveFirewall } from '@/features/labs/terminal/packs/liveFirewall'
import type { WorkspaceProps } from './types'
import './live.css'

/** Live firewall: traffic never stops, and every change of a rule works at once. The buttons type commands into the terminal below. */
export function FirewallWorkspace({ emit }: WorkspaceProps) {
  const [{ wall, shell }] = useState(createLiveFirewall)
  return <LabShell create={() => shell} emit={emit} board={type => <FirewallBoard wall={wall} type={type} emit={emit} />} />
}

const TICK = 620
const HOLD = 16
const WINDOW = 24
interface Seen { packet: Packet; verdict: Verdict; rule: number | null; ruleId: number | null }
const icons: Record<NodeId, ReactNode> = {
  customers: <ShoppingCart size={16} />, guesser: <Skull size={16} />, scanner: <Skull size={16} />, flood: <Waves size={16} />, outside: <Globe size={16} />,
  shop: <Server size={16} />, database: <Database size={16} />, admin: <UserCog size={16} />, office: <Monitor size={16} />,
}
const nodesOf = (side: 'in' | 'out') => (Object.keys(wallNodes) as NodeId[]).filter(id => wallNodes[id].side === side)
const share = (seen: Seen[], want: Verdict) => { const mine = seen.filter(item => item.packet.kind.want === want); return mine.length ? Math.round(mine.filter(item => item.verdict === want).length / mine.length * 100) : null }

function FirewallBoard({ wall, type, emit }: { wall: Wall; type: (line: string) => void; emit: (event: string) => void }) {
  const [live, setLive] = useState<{ count: number; seen: Seen[]; hits: Record<string, number>; held: number }>({ count: 0, seen: [], hits: {}, held: 0 })
  const [running, setRunning] = useState(true)
  const stage = useRef<HTMLDivElement>(null)
  const show = useTrafficPicture(stage)
  const now = useRef(live)

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      if (document.hidden) return
      const before = now.current
      const packet = packetAt(before.count)
      const { verdict, rule } = decide(wall, packet)
      const key = rule === null ? 'default' : String(wall.rules[rule - 1].id)
      now.current = {
        count: before.count + 1,
        seen: [{ packet, verdict, rule, ruleId: rule === null ? null : wall.rules[rule - 1].id }, ...before.seen].slice(0, WINDOW),
        hits: { ...before.hits, [key]: (before.hits[key] ?? 0) + 1 },
        held: wallIsRight(wall) ? Math.min(HOLD, before.held + 1) : 0,
      }
      setLive(now.current)
      show(packet, verdict)
      if (now.current.held === HOLD && before.held < HOLD) emit('wall:held')
    }, TICK)
    return () => window.clearInterval(timer)
  }, [running, wall, show, emit])

  const good = share(live.seen, 'allow')
  const bad = share(live.seen, 'deny')
  return (
    <section className="special-workspace live-board" aria-label="Live firewall">
      <header><div><BrickWall size={20} /><b>Live firewall</b></div><button type="button" className="live-pause" onClick={() => setRunning(value => !value)}>{running ? <><Pause size={13} />Pause traffic</> : <><Play size={13} />Resume traffic</>}</button></header>

      <div className="wall-meters">
        <Meter label="Good traffic let through" value={good} />
        <Meter label="Attacks stopped" value={bad} />
        <Meter label={live.held === HOLD ? 'Held. Well done' : live.held ? 'Everything right, hold on…' : 'Hold it for ten seconds'} value={Math.round(live.held / HOLD * 100)} />
      </div>

      <div className="wall-stage" ref={stage}>
        <div className="wall-side">{nodesOf('out').map(id => <Node key={id} id={id} />)}</div>
        <div className="wall-bricks" data-node="wall"><BrickWall size={22} /><b>edge-fw</b><small>{wall.rules.length} rule{wall.rules.length === 1 ? '' : 's'}<br />default {wall.policy}</small></div>
        <div className="wall-side">{nodesOf('in').map(id => <Node key={id} id={id} />)}</div>
        <canvas aria-hidden="true" />
      </div>

      <div className="wall-columns">
        <div className="ws-card">
          <h4>Rules, read from the top</h4>
          <ol className="wall-rules">
            {wall.rules.map((rule, index) => (
              <li key={rule.id} data-hot={live.seen[0]?.ruleId === rule.id ? live.count : undefined}>
                <b>{index + 1}</b><span className={`action-toggle ${rule.action}`}>{rule.action}</span>
                <span className="wall-match">{rule.from} → {rule.to}<small>{rule.port === 'any' ? 'every port' : `port ${rule.port}`} · {live.hits[rule.id] ?? 0} hits</small></span>
                <span className="order-cell">
                  <button type="button" className="icon-button" aria-label={`Move rule ${index + 1} up`} disabled={index === 0} onClick={() => type(`move ${index + 1} up`)}><ArrowUp size={13} /></button>
                  <button type="button" className="icon-button" aria-label={`Move rule ${index + 1} down`} disabled={index === wall.rules.length - 1} onClick={() => type(`move ${index + 1} down`)}><ArrowDown size={13} /></button>
                  <button type="button" className="icon-button" aria-label={`Delete rule ${index + 1}`} onClick={() => type(`ufw delete ${index + 1}`)}><Trash2 size={13} /></button>
                </span>
              </li>
            ))}
            <li className="wall-default"><b>–</b><button type="button" className={`action-toggle ${wall.policy}`} onClick={() => type(`ufw default ${wall.policy === 'allow' ? 'deny' : 'allow'}`)} aria-label={`Default policy: ${wall.policy}. Change it`}>{wall.policy}</button><span className="wall-match">Everything else<small>default policy · {live.hits.default ?? 0} hits</small></span></li>
          </ol>
          <RuleForm type={type} />
        </div>

        <div className="ws-card">
          <h4>Live log</h4>
          <ul className="wall-log">
            {live.seen.slice(0, 7).map(({ packet, verdict, rule }) => (
              <li key={packet.number} className={verdict === packet.kind.want ? 'right' : 'wrong'}>
                <span className={`wall-verdict ${verdict}`}>{verdict === 'allow' ? 'in' : 'stop'}</span>
                <span><b>{packet.kind.label}</b><small>{packet.from} → {packet.to}:{packet.port} · {rule ? `rule ${rule}` : 'default'}</small></span>
                {packet.kind.want === 'deny' && verdict === 'allow' && <button type="button" onClick={() => type(`ufw insert 1 deny from ${packet.from}`)} aria-label={`Block everything from ${packet.from}`}><Ban size={13} />Block</button>}
              </li>
            ))}
            {!live.seen.length && <li className="ws-muted">Waiting for the first packet…</li>}
          </ul>
          <div className="ws-actions"><button type="button" className="button compact primary" onClick={() => type('test')}><Check size={14} />Test my rules</button><button type="button" className="button compact secondary" onClick={() => type('cat network.txt')}><CircleHelp size={14} />Who is who</button><button type="button" className="button compact secondary" onClick={() => type('ufw reset')}>Start again</button></div>
        </div>
      </div>
    </section>
  )
}

function Node({ id }: { id: NodeId }) {
  const node = wallNodes[id]
  return <div className={`wall-node ${['guesser', 'scanner', 'flood'].includes(id) ? 'hostile' : ''}`} data-node={id}>{icons[id]}<span><b>{node.name}</b><small>{node.address}</small></span></div>
}

function Meter({ label, value }: { label: string; value: number | null }) {
  return <div className={value === 100 ? 'full' : ''}><span>{value === 100 && <ShieldCheck size={13} />}{label}</span><b>{value === null ? '–' : `${value}%`}</b><i><u style={{ width: `${value ?? 0}%` }} /></i></div>
}

function RuleForm({ type }: { type: (line: string) => void }) {
  const [rule, setRule] = useState({ action: 'allow', from: 'any', to: 'any', port: '443', top: false })
  const problem = !readAddress(rule.from) ? 'From: use any, an address or a range.' : !readAddress(rule.to) ? 'To: use any, an address or a range.' : !readPort(rule.port) ? 'Port: any, or 1 to 65535.' : ''
  const line = `ufw ${rule.top ? 'insert 1 ' : ''}${rule.action} from ${rule.from.trim()} to ${rule.to.trim()}${rule.port.trim().toLowerCase() === 'any' ? '' : ` port ${rule.port.trim()}`}`
  const field = (name: 'from' | 'to' | 'port', label: string, list: string) => <label>{label}<input value={rule[name]} list={list} maxLength={24} spellCheck={false} autoComplete="off" onChange={event => setRule({ ...rule, [name]: event.target.value })} /></label>
  const submit = (event: FormEvent) => { event.preventDefault(); if (!problem) type(line) }
  return (
    <form className="wall-form" onSubmit={submit}>
      <label>Action<select value={rule.action} onChange={event => setRule({ ...rule, action: event.target.value })}><option value="allow">allow</option><option value="deny">deny</option></select></label>
      {field('from', 'From', 'wall-addresses')}{field('to', 'To', 'wall-addresses')}{field('port', 'Port', 'wall-ports')}
      <label className="wall-top"><input type="checkbox" checked={rule.top} onChange={event => setRule({ ...rule, top: event.target.checked })} />Put it at the top</label>
      <button type="submit" className="button compact secondary" disabled={!!problem}><Plus size={14} />Add rule</button>
      <code>{problem || line}</code>
      <datalist id="wall-addresses"><option value="any" />{Object.values(wallNodes).filter(node => /\d/.test(node.address)).map(node => <option key={node.name} value={node.address}>{node.name}</option>)}</datalist>
      <datalist id="wall-ports"><option value="any" /><option value="22">SSH</option><option value="443">HTTPS</option><option value="5432">PostgreSQL</option></datalist>
    </form>
  )
}

/* ------------------------------------------------------------------ */
/* The moving packets                                                  */
/* ------------------------------------------------------------------ */

interface Flying { path: Array<[number, number]>; stopped: boolean; bad: boolean; born: number }
const FLIGHT = 1500

/** Draws packets on the canvas of the stage. It only runs while something moves. */
function useTrafficPicture(stage: RefObject<HTMLDivElement | null>) {
  const flying = useRef<Flying[]>([])
  const frame = useRef(0)
  useEffect(() => () => window.cancelAnimationFrame(frame.current), [])
  const [show] = useState(() => (packet: Packet, verdict: Verdict) => {
    const box = stage.current
    const canvas = box?.querySelector('canvas')
    if (!box || !canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const area = box.getBoundingClientRect()
    if (!area.width) return
    const spot = (name: string, inner = true): [number, number] => {
      const rect = box.querySelector(`[data-node="${name}"]`)!.getBoundingClientRect()
      const onLeft = rect.left - area.left < area.width / 2
      return [(inner ? onLeft ? rect.right : rect.left : rect.left + rect.width / 2) - area.left, rect.top + rect.height / 2 - area.top]
    }
    const start = spot(packet.kind.start)
    const end = spot(packet.kind.end)
    const middle: [number, number] = [spot('wall', false)[0], (start[1] + end[1]) / 2]
    flying.current.push({ path: verdict === 'allow' ? [start, middle, end] : [start, middle], stopped: verdict === 'deny', bad: packet.kind.want === 'deny', born: performance.now() })
    const style = getComputedStyle(box)
    const colours = { good: style.getPropertyValue('--green').trim() || '#54d68b', bad: style.getPropertyValue('--red').trim() || '#ff6572' }
    const density = Math.min(window.devicePixelRatio || 1, 2)
    if (canvas.width !== Math.round(area.width * density) || canvas.height !== Math.round(area.height * density)) { canvas.width = Math.round(area.width * density); canvas.height = Math.round(area.height * density) }
    const context = canvas.getContext('2d')!
    const draw = (time: number) => {
      context.setTransform(density, 0, 0, density, 0, 0)
      context.clearRect(0, 0, canvas.width, canvas.height)
      flying.current = flying.current.filter(item => time - item.born < FLIGHT + 380)
      for (const { path, stopped, bad, born } of flying.current) {
        const legs = path.length - 1
        const at = (part: number): [number, number] => {
          const leg = Math.min(legs - 1, Math.floor(part * legs))
          const inside = part * legs - leg
          return [path[leg][0] + (path[leg + 1][0] - path[leg][0]) * inside, path[leg][1] + (path[leg + 1][1] - path[leg][1]) * inside]
        }
        const duration = stopped ? FLIGHT / 2 : FLIGHT
        const part = Math.max(0, Math.min(1, (time - born) / duration))
        context.fillStyle = context.strokeStyle = bad ? colours.bad : colours.good
        if (part < 1) {
          for (let tail = 0; tail < 7; tail += 1) {
            const [x, y] = at(Math.max(0, part - tail * .02))
            context.globalAlpha = (1 - tail / 7) * .9
            context.beginPath(); context.arc(x, y, 4.6 - tail * .5, 0, 7); context.fill()
          }
        } else {
          const after = Math.min(1, (time - born - duration) / 380)
          const [x, y] = at(1)
          context.globalAlpha = 1 - after
          context.lineWidth = 2
          context.beginPath(); context.arc(x, y, 5 + after * 15, 0, 7); context.stroke()
          if (stopped) { context.beginPath(); context.moveTo(x - 5, y - 5); context.lineTo(x + 5, y + 5); context.moveTo(x + 5, y - 5); context.lineTo(x - 5, y + 5); context.stroke() }
        }
      }
      context.globalAlpha = 1
      frame.current = flying.current.length ? window.requestAnimationFrame(draw) : 0
    }
    if (!frame.current) frame.current = window.requestAnimationFrame(draw)
  })
  return show
}
