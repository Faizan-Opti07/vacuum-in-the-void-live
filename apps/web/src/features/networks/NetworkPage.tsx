import { ArrowLeft, BrickWall, Cable, Database, Laptop, Monitor, MousePointer2, Router, Server } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { DataNotice, SignInFirst } from '@/features/auth/AccountNotice'
import { useAuth } from '@/features/auth/AuthProvider'
import { api } from '@/shared/api'
import { prefersStill } from '@/shared/motion/prefersStill'
import { NetworkDrawing, Packet } from '@/shared/network/NetworkDrawing'
import { DRAG_TYPE, onTable, type Point } from '@/shared/network/table'
import { useServerAction, useServerData } from '@/shared/useServerData'
import { AttackPanel } from './AttackPanel'
import { BuildPanel } from './BuildPanel'
import {
  freeSpot, HEIGHT, marks, MOST_DEVICES, nextName, onWay, outsideAddress, palette, placed, shapeOf, travelled, typeNames, WIDTH,
  type AttackResult, type Connection, type Device, type PaletteKey, type SavedRun, type ScoreReport, type Topology,
} from './network'
import { SavedRuns } from './SavedRuns'
import { ScorePanel } from './ScorePanel'
import './networks.css'

const icons = { outside: Laptop, pc: Monitor, router: Router, firewall: BrickWall, server: Server, database: Database }
const tabs = { build: 'Build', attack: 'Attack', score: 'Score' }
type Tab = keyof typeof tabs

export function NetworkPage() {
  const { user, token } = useAuth()
  const { networkId = '' } = useParams()
  return (
    <main className="page network-page">
      <Link className="network-back" to="/networks"><ArrowLeft size={15} />My networks</Link>
      {user && token ? <NetworkLoader key={networkId} id={networkId} token={token} /> : <SignInFirst><h2>Networks are saved in an account</h2><p>Sign in to open this one.</p></SignInFirst>}
    </main>
  )
}

function NetworkLoader({ id, token }: { id: string; token: string }) {
  const [topology, reload] = useServerData<Topology>(`/networks/${encodeURIComponent(id)}/topology`, token)
  return topology.state === 'ready' ? <Builder loaded={topology.data} token={token} /> : <DataNotice data={topology} what="a place to build networks" reload={reload} />
}

/** Every change is saved at once. The page then changes its own copy, because the server only allows a limited number of requests. */
function Builder({ loaded, token }: { loaded: Topology; token: string }) {
  const [net, setNet] = useState<Topology>(() => ({ ...loaded, devices: placed(loaded.devices) }))
  const id = net.network.network_id
  const [runs, reloadRuns] = useServerData<SavedRun[]>(`/simulations?network_id=${id}&limit=100`, token)
  const { busy, error, run } = useServerAction()
  const [tab, setTab] = useState<Tab>('build')
  const [mode, setMode] = useState<'select' | 'cable'>('select')
  const [selected, setSelected] = useState<string | null>(null)
  const [cableFrom, setCableFrom] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [notice, setNotice] = useState('')
  const [result, setResult] = useState<AttackResult | null>(null)
  const [report, setReport] = useState<ScoreReport | null>(null)
  /** The saved score is older than the network. */
  const [changed, setChanged] = useState(false)

  const device = net.devices.find(item => item.device_id === selected)
  const cable = net.connections.find(item => item.connection_id === selected)
  const nameOf = (deviceId: string) => net.devices.find(item => item.device_id === deviceId)?.device_name ?? ''

  /** After a saved change that can alter how attacks end. */
  function change(update: (current: Topology) => Topology) {
    setNet(update); setChanged(true); setReport(null); setResult(null)
  }

  /* Places are saved a moment after the last move. */
  const moves = useRef(new Map<string, Point>())
  const timer = useRef(0)
  const saveMoves = useCallback(() => {
    window.clearTimeout(timer.current)
    for (const [deviceId, { x, y }] of moves.current) api(`/devices/${deviceId}`, { method: 'PUT', token, body: { pos_x: x, pos_y: y } }).catch(() => setNotice('The new place of a device was not saved.'))
    moves.current.clear()
  }, [token])
  useEffect(() => saveMoves, [saveMoves])
  function move(deviceId: string, { x, y }: Point) {
    setNet(current => ({ ...current, devices: current.devices.map(item => item.device_id === deviceId ? { ...item, pos_x: x, pos_y: y } : item) }))
    moves.current.set(deviceId, { x, y })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(saveMoves, 700)
  }

  /* Keyboard users go straight to what they opened. */
  const titleRef = useRef<HTMLHeadingElement>(null)
  const goToPanel = useRef(false)
  useEffect(() => { if (goToPanel.current) { goToPanel.current = false; titleRef.current?.focus() } })
  function select(next: string | null, byKeyboard = false) {
    setSelected(next); setAsking(false); setNotice('')
    if (next) setTab('build')
    goToPanel.current = byKeyboard
  }

  function add(key: PaletteKey, at?: Point) {
    if (net.devices.length >= MOST_DEVICES) return setNotice(`${MOST_DEVICES} devices is the most this table holds. Remove one first.`)
    const { type, prefix, about } = palette[key]
    const spot = at ? onTable(at, WIDTH, HEIGHT) : freeSpot(key, net.devices.map(item => ({ x: item.pos_x, y: item.pos_y })))
    void run('add', async () => {
      const fresh = await api<Device>(`/networks/${id}/devices`, { method: 'POST', token, body: { device_name: nextName(prefix, net.devices), device_type: type, pos_x: spot.x, pos_y: spot.y, ...(key === 'outside' && { ip_address: outsideAddress(net.devices) }) } })
      change(current => ({ ...current, devices: [...current.devices, fresh] }))
      setMode('select'); setCableFrom(null); select(fresh.device_id)
      setNotice(`${fresh.device_name} added. ${about}`)
    })
  }

  function connect(from: string, to: string) {
    if (from === to) return setNotice('A cable needs two different devices.')
    if (net.connections.some(item => [item.source_device_id, item.target_device_id].includes(from) && [item.source_device_id, item.target_device_id].includes(to))) return setNotice(`${nameOf(from)} and ${nameOf(to)} are already connected.`)
    void run('cable', async () => {
      const fresh = await api<Connection>(`/networks/${id}/connections`, { method: 'POST', token, body: { source_device_id: from, target_device_id: to } })
      change(current => ({ ...current, connections: [...current.connections, fresh] }))
      setNotice(`${nameOf(from)} and ${nameOf(to)} are connected.`)
    })
  }
  function pickEnd(deviceId: string) {
    if (!cableFrom) { setCableFrom(deviceId); return setNotice(`Now choose the device to connect ${nameOf(deviceId)} to.`) }
    setCableFrom(null)
    connect(cableFrom, deviceId)
  }

  function removeCable(connectionId: string) {
    void run('remove', async () => {
      await api(`/connections/${connectionId}`, { method: 'DELETE', token })
      change(current => ({ ...current, connections: current.connections.filter(item => item.connection_id !== connectionId) }))
      if (selected === connectionId) select(null, true)
      setNotice('Cable removed.')
    })
  }
  function removeDevice(target: Device) {
    void run('remove', async () => {
      const gone = target.device_id
      moves.current.delete(gone)
      await api(`/devices/${gone}`, { method: 'DELETE', token })
      change(current => ({
        ...current,
        devices: current.devices.filter(item => item.device_id !== gone),
        connections: current.connections.filter(item => item.source_device_id !== gone && item.target_device_id !== gone),
        services: current.services.filter(item => item.device_id !== gone),
        firewall_rules: current.firewall_rules.filter(item => item.device_id !== gone),
      }))
      select(null, true)
      setNotice(`${target.device_name} removed.`)
      reloadRuns()
    })
  }

  function showResult(next: AttackResult) {
    setResult(next); setNotice('')
    setChanged(false)
    setNet(current => ({
      ...current,
      network: { ...current.network, security_score: next.security_score.score },
      devices: current.devices.map(item => item.device_id === next.target.device_id ? { ...item, security_status: next.target_status_after }
        : item.device_id === next.attacker.device_id && next.attack_type === 'LATERAL_MOVE' && next.final_result === 'COMPROMISED' ? { ...item, security_status: 'PIVOT' } : item),
    }))
    reloadRuns()
  }

  function onTabKey(event: KeyboardEvent) {
    const names = Object.keys(tabs) as Tab[]
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    const next = names[(names.indexOf(tab) + step + names.length) % names.length]
    setTab(next)
    document.getElementById(`tab-${next}`)?.focus()
  }

  const way = result ? travelled(result) : []
  const hint = mode === 'cable' ? 'Choose two devices to connect them.' : net.devices.length ? 'Drag a device to move it. Select one to change it.' : 'The table is empty. Add an outside PC, a firewall and a server, then connect them with cables.'

  return (
    <>
      <header className="page-heading"><div><h1>{net.network.name}</h1>{net.network.description && <p>{net.network.description}</p>}</div></header>
      <div className="network-columns">
        <section className="panel network-board" aria-label="Network table">
          <div className="lan-tools">
            <div className="lan-modes" role="group" aria-label="Tool">
              <button type="button" aria-pressed={mode === 'select'} onClick={() => { setMode('select'); setCableFrom(null); setNotice('') }}><MousePointer2 size={15} />Select</button>
              <button type="button" aria-pressed={mode === 'cable'} onClick={() => { setMode('cable'); setCableFrom(null); setNotice('') }}><Cable size={15} />Cable</button>
            </div>
            <div className="lan-palette" role="group" aria-label="Add a device">
              {(Object.keys(palette) as PaletteKey[]).map(key => {
                const Icon = icons[key]
                return <button type="button" key={key} draggable title={`${palette[key].about} Click to add, or drag it onto the table.`} onDragStart={event => event.dataTransfer.setData(DRAG_TYPE, key)} onClick={() => add(key)}><Icon size={16} />{palette[key].label}</button>
              })}
            </div>
          </div>
          <NetworkDrawing
            width={WIDTH} height={HEIGHT} mode={mode} selected={selected} cableFrom={cableFrom}
            devices={net.devices.map(item => {
              const mark = marks[item.security_status]
              return { id: item.device_id, shape: shapeOf(item), name: item.device_name, x: item.pos_x, y: item.pos_y, lines: [item.ip_address], mark, label: `${item.device_name}, ${typeNames[item.device_type]}, ${item.ip_address}${mark ? `, ${mark.text}` : ''}` }
            })}
            cables={net.connections.map(item => ({ id: item.connection_id, a: item.source_device_id, b: item.target_device_id, label: `Cable from ${nameOf(item.source_device_id)} to ${nameOf(item.target_device_id)}`, lit: onWay(item, way) }))}
            onSelect={select} onConnect={pickEnd} onMove={move} onRemove={() => { if (device) { setTab('build'); setAsking(true) } else if (cable) removeCable(cable.connection_id) }}
            onDrop={(key, at) => { if (key in palette) add(key as PaletteKey, at) }}
          >
            {result && !prefersStill() && <Packet key={result.simulation_id} points={way.flatMap(step => net.devices.filter(item => item.device_id === step).map(item => ({ x: item.pos_x, y: item.pos_y })))} lost={result.final_result === 'BLOCKED'} />}
          </NetworkDrawing>
          <p className="lan-notice" role="status">{busy ? 'Saving…' : notice || hint}</p>
          {error && <p className="action-error" role="alert">{error}</p>}
        </section>

        <section className="panel network-side" aria-label="Tools">
          <div className="network-tabs" role="tablist" aria-label="Tools" onKeyDown={onTabKey}>
            {(Object.keys(tabs) as Tab[]).map(key => <button type="button" role="tab" id={`tab-${key}`} key={key} aria-selected={tab === key} aria-controls="network-panel" tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>{tabs[key]}</button>)}
          </div>
          <div className="network-panel" id="network-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === 'build' && <BuildPanel
              net={net} token={token} device={device} cable={cable} titleRef={titleRef} busy={busy !== null} asking={asking} setAsking={setAsking}
              change={change} rename={network => setNet(current => ({ ...current, network: { ...current.network, name: network.name } }))} say={setNotice} connect={connect} removeCable={removeCable} removeDevice={removeDevice}
            />}
            {tab === 'attack' && <AttackPanel net={net} token={token} result={result} show={showResult} start={() => setResult(null)} healed={() => { setNet(current => ({ ...current, devices: current.devices.map(item => ({ ...item, security_status: 'SECURE' })) })); setResult(null) }} />}
            {tab === 'score' && <ScorePanel net={net} token={token} report={report} changed={changed} show={next => { setReport(next); setChanged(false); setNet(current => ({ ...current, network: { ...current.network, security_score: next.score } })) }} />}
          </div>
        </section>

        <SavedRuns runs={runs} reload={reloadRuns} token={token} />
      </div>
    </>
  )
}
