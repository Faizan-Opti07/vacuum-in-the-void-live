import { Cable as CableIcon, Eraser, Globe, Laptop, Monitor, MousePointer2, Network, Router as RouterIcon, Server, SquareTerminal, Trash2, Waypoints } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { addressProblem, cableAt, connect, kinds, MOST_DEVICES, portName, prefixes, runCommand, startLan, type CommandResult, type DeviceKind, type Trip } from '@/features/labs/scenarios/lan'
import { changeLan, LAN_HEIGHT as HEIGHT, LAN_WIDTH as WIDTH, newDeviceId, readLan } from '@/features/labs/scenarios/lanTable'
import { calcSubnet } from '@/features/labs/scenarios/network'
import { useSharedReducer } from '@/features/team/useShared'
import { prefersStill } from '@/shared/motion/prefersStill'
import { NetworkDrawing, Packet } from '@/shared/network/NetworkDrawing'
import { DRAG_TYPE, HOP_MS, onTable, type Point } from '@/shared/network/table'
import type { WorkspaceProps } from './types'
import './lan.css'

const icons = { pc: Monitor, laptop: Laptop, switch: Network, router: RouterIcon, server: Server }
interface Flight { id: number; trip: Trip }

export function LanWorkspace({ emit }: WorkspaceProps) {
  const [mode, setMode] = useState<'select' | 'cable'>('select')
  const [selected, setSelected] = useState<string | null>(null)
  const [cableFrom, setCableFrom] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [flight, setFlight] = useState<Flight | null>(null)
  const [log, setLog] = useState<Array<{ text: string; kind: 'typed' | 'ok' | 'bad' }>>([])
  const [line, setLine] = useState('')
  const [page, setPage] = useState<{ host: string; server: string } | null>(null)
  const history = useRef<string[]>([])
  const historyAt = useRef(0)
  const logRef = useRef<HTMLDivElement>(null)
  const timer = useRef(0)
  const flights = useRef(0)
  /** Shows the answer of the command whose packet is still travelling. */
  const arrive = useRef<(() => void) | null>(null)
  const [busy, setBusy] = useState(false)

  const [lan, act] = useSharedReducer({
    channel: 'lan', start: startLan, reduce: changeLan, read: readLan,
    after(action, state, { mine, by, live }) {
      if (action.do === 'run') {
        const from = state.devices.find(item => item.id === action.id)
        if (!from || from.kind === 'switch') return
        arrive.current?.()
        const result = runCommand(state, from.id, action.line)
        setPage(null)
        setLog(current => [...current.slice(-150), { text: `${by && `(${by}) `}${from.name}> ${action.line}`, kind: 'typed' }])
        const show = () => {
          window.clearTimeout(timer.current)
          arrive.current = null
          setLog(current => [...current, ...result.lines.map(text => ({ text, kind: result.ok ? 'ok' as const : 'bad' as const }))])
          if (result.page) setPage({ host: result.page, server: state.devices.find(item => item.id === result.trip!.path.at(-1))!.name })
          if (result.event) emit(result.event)
          setBusy(false)
        }
        if (!result.trip || !live) { setFlight(null); return show() }
        setFlight({ id: ++flights.current, trip: result.trip })
        const hops = (result.trip.path.length - 1) * (result.trip.ok ? 2 : 1)
        if (!hops || prefersStill()) return show()
        setBusy(true)
        arrive.current = show
        timer.current = window.setTimeout(show, hops * HOP_MS)
        return
      }
      if (action.do !== 'move') setFlight(null)
      if (action.do === 'load') {
        window.clearTimeout(timer.current)
        arrive.current = null
        setSelected(null); setCableFrom(null); setMode('select'); setLog([]); setPage(null); setBusy(false)
        setNotice(`${mine ? '' : `${by}: `}${action.what === 'example' ? 'A finished example: two networks, a router and a server. Select PC1 and try: ping 192.168.2.10' : 'Fresh table.'}`)
      }
    },
  })

  const device = lan.devices.find(item => item.id === selected)
  const cable = lan.cables.find(item => item.id === selected)
  const host = device && device.kind !== 'switch' ? device : undefined

  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }) }, [log])

  function add(kind: DeviceKind, at?: Point) {
    if (lan.devices.length >= MOST_DEVICES) return setNotice(`${MOST_DEVICES} devices is the most this table holds. Remove one first.`)
    // Without a drop point, take the first free place on the table.
    const places = [105, 275, 190, 60, 330].flatMap(y => [560, 690, 420, 270, 130, 60].map(x => ({ x, y })))
    const place = at ?? places.find(spot => lan.devices.every(item => Math.hypot(item.x - spot.x, item.y - spot.y) > 118)) ?? { x: 380, y: 200 }
    const spot = onTable(place, WIDTH, HEIGHT)
    const id = newDeviceId(kind)
    act({ do: 'add', kind, id, ...spot })
    setSelected(id)
    setMode('select')
    setNotice(`${kinds[kind].label} added. ${kinds[kind].about}`)
  }

  function choose(id: string) {
    const from = lan.devices.find(item => item.id === cableFrom)
    if (!from) { setCableFrom(id); setNotice(`Now click the device to connect ${lan.devices.find(item => item.id === id)!.name} to.`); return }
    const { error } = connect(lan, from.id, id)
    if (!error) act({ do: 'connect', from: from.id, to: id })
    setNotice(error ?? 'Connected. Click two more devices, or choose Select.')
    setCableFrom(null)
  }

  function remove() {
    const target = device ?? cable
    if (!target) return
    act({ do: 'remove', id: target.id })
    setNotice(device ? `${device.name} removed.` : 'Cable removed.')
    setSelected(null)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const typed = line.trim()
    if (!host || busy || !typed) return
    history.current.push(typed)
    historyAt.current = history.current.length
    setLine('')
    if (/^(clear|cls)$/i.test(typed)) return setLog([])
    act({ do: 'run', id: host.id, line: typed })
  }
  function recall(event: KeyboardEvent) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    historyAt.current = Math.max(0, Math.min(history.current.length, historyAt.current + (event.key === 'ArrowUp' ? -1 : 1)))
    setLine(history.current[historyAt.current] ?? '')
  }

  const canTravel = !prefersStill()
  return (
    <div className="special-workspace lan-workspace">
      <header><div><Waypoints size={20} /><b>Network table</b></div><span>{lan.devices.length} devices · {lan.cables.length} cables</span></header>

      <div className="lan-tools">
        <div className="lan-modes" role="group" aria-label="Tool">
          <button type="button" aria-pressed={mode === 'select'} onClick={() => { setMode('select'); setCableFrom(null); setNotice('') }}><MousePointer2 size={15} />Select</button>
          <button type="button" aria-pressed={mode === 'cable'} onClick={() => { setMode('cable'); setCableFrom(null); setNotice('Click the first device.') }}><CableIcon size={15} />Cable</button>
        </div>
        <div className="lan-palette" role="group" aria-label="Add a device">
          {(Object.keys(kinds) as DeviceKind[]).map(kind => {
            const Icon = icons[kind]
            return <button type="button" key={kind} draggable title={`${kinds[kind].about} Click to add, or drag it onto the table.`} onDragStart={event => event.dataTransfer.setData(DRAG_TYPE, kind)} onClick={() => add(kind)}><Icon size={16} />{kinds[kind].label}</button>
          })}
        </div>
        <div className="lan-files"><button type="button" onClick={() => act({ do: 'load', what: 'example' })}>Show an example</button><button type="button" onClick={() => act({ do: 'load', what: 'start' })}><Eraser size={14} />Start over</button></div>
      </div>

      <NetworkDrawing
        width={WIDTH} height={HEIGHT} mode={mode} selected={selected} cableFrom={cableFrom}
        devices={lan.devices.map(item => ({
          id: item.id, shape: item.kind, name: item.name, x: item.x, y: item.y,
          lines: item.kind === 'switch' ? [] : item.ports.some(port => port.ip) ? item.ports.map(port => port.ip).filter(Boolean).slice(0, 2) : ['no IP'],
          label: `${item.name}, ${item.ports.map(port => port.ip).filter(Boolean).join(' and ') || (item.kind === 'switch' ? 'switch' : 'no address')}`,
        }))}
        cables={lan.cables.map(item => {
          const [a, b] = [item.a, item.b].map(end => { const entry = lan.devices.find(found => found.id === end.device)!; return `${entry.name} ${portName(entry, end.port)}` })
          return { id: item.id, a: item.a.device, b: item.b.device, label: `Cable from ${a} to ${b}` }
        })}
        onSelect={setSelected} onConnect={choose} onRemove={remove}
        onMove={(id, to) => act({ do: 'move', id, ...to }, `move:${id}`)}
        onDrop={(kind, at) => { if (kind in kinds) add(kind as DeviceKind, at) }}
      >
        {flight && canTravel && <Packet key={flight.id} points={flight.trip.path.flatMap(id => lan.devices.filter(item => item.id === id))} back={flight.trip.ok} lost={!flight.trip.ok} />}
      </NetworkDrawing>
      <p className="lan-notice" role="status">{notice || (mode === 'cable' ? 'Click two devices to connect them.' : 'Drag devices to move them. Select one to set its address and open its command prompt.')}</p>

      <div className="lan-panels">
        <section className="ws-card" aria-label="Settings">
          {!device && !cable && <><h4>SETTINGS</h4><p className="ws-muted">Select a device on the table.</p></>}
          {cable && <><h4>CABLE</h4><p className="ws-muted">{[cable.a, cable.b].map(end => { const item = lan.devices.find(entry => entry.id === end.device)!; return `${item.name} (${portName(item, end.port)})` }).join(' to ')}</p></>}
          {device && <>
            <h4>{kinds[device.kind].label.toUpperCase()}</h4>
            <label className="lan-field"><span>Name</span><input value={device.name} maxLength={14} onChange={event => act({ do: 'text', id: device.id, field: 'name', value: event.target.value }, `name:${device.id}`)} onBlur={() => { if (!device.name.trim()) act({ do: 'text', id: device.id, field: 'name', value: kinds[device.kind].label }, `name:${device.id}`) }} /></label>
            {device.kind === 'switch' ? <p className="ws-muted">{kinds.switch.about} {device.ports.filter((_, i) => cableAt(lan, device.id, i)).length} of 8 ports in use.</p> : device.ports.map((port, i) => {
              const problem = port.ip ? addressProblem(port.ip, port.prefix) : null
              const label = device.kind === 'router' ? `${portName(device, i)} ` : ''
              return (
                <div className="lan-port-fields" key={i}>
                  <label className="lan-field"><span>{label}IP address</span><input value={port.ip} inputMode="decimal" maxLength={40} placeholder={`192.168.${i + 1}.${device.kind === 'router' ? 1 : 10}`} aria-invalid={problem !== null} onChange={event => act({ do: 'port', id: device.id, port: i, ip: event.target.value.trim() }, `ip:${i}:${device.id}`)} /></label>
                  <label className="lan-field"><span>{label}Subnet mask</span><select value={port.prefix} onChange={event => act({ do: 'port', id: device.id, port: i, prefix: Number(event.target.value) })}>{prefixes.map(prefix => <option value={prefix} key={prefix}>{calcSubnet('0.0.0.0', prefix)!.mask} (/{prefix})</option>)}</select></label>
                  {problem && <small>{problem}.</small>}
                </div>
              )
            })}
            {device.kind !== 'switch' && <div className="lan-port-fields">
              <label className="lan-field"><span>{device.kind === 'router' ? 'Default route (optional)' : 'Default gateway'}</span><input value={device.gateway} inputMode="decimal" maxLength={40} onChange={event => act({ do: 'text', id: device.id, field: 'gateway', value: event.target.value.trim() }, `gateway:${device.id}`)} /></label>
              {device.kind !== 'router' && <label className="lan-field"><span>DNS server</span><input value={device.dns} inputMode="decimal" maxLength={40} onChange={event => act({ do: 'text', id: device.id, field: 'dns', value: event.target.value.trim() }, `dns:${device.id}`)} /></label>}
            </div>}
            {device.kind === 'server' && <fieldset className="lan-services">
              <legend>Services</legend>
              <label><input type="checkbox" checked={device.web} onChange={event => act({ do: 'service', id: device.id, service: 'web', on: event.target.checked })} />Web (HTTP)</label>
              <label><input type="checkbox" checked={device.dnsOn} onChange={event => act({ do: 'service', id: device.id, service: 'dnsOn', on: event.target.checked })} />DNS</label>
              {device.dnsOn && <div className="lan-port-fields"><label className="lan-field"><span>Record name</span><input value={device.record.name} maxLength={60} onChange={event => act({ do: 'text', id: device.id, field: 'recordName', value: event.target.value }, `recordName:${device.id}`)} /></label><label className="lan-field"><span>Points to IP</span><input value={device.record.ip} inputMode="decimal" maxLength={40} onChange={event => act({ do: 'text', id: device.id, field: 'recordIp', value: event.target.value.trim() }, `recordIp:${device.id}`)} /></label></div>}
            </fieldset>}
          </>}
          {(device || cable) && <button type="button" className="link-danger" onClick={remove}><Trash2 size={13} />Remove {device ? device.name : 'cable'}</button>}
        </section>

        <section className="lan-prompt always-dark" aria-label="Command prompt">
          <header><SquareTerminal size={14} />{host ? `${host.name} command prompt` : 'Command prompt'}</header>
          <div className="lan-log" ref={logRef} role="log" tabIndex={0} aria-label="Command output">
            {log.length ? log.map((item, i) => <pre className={item.kind} key={i}>{item.text || ' '}</pre>) : <pre>{host ? 'Type help to see the commands.' : 'Select a PC, laptop, server or router first.'}</pre>}
            {page && <div className="lan-page"><span><Globe size={12} />http://{page.host}</span><b>Welcome to {page.server}</b><p>This page came from the server on your own network.</p></div>}
          </div>
          <form onSubmit={submit}><label htmlFor="lan-command">{host ? `${host.name}>` : '>'}</label><input id="lan-command" maxLength={300} value={line} disabled={!host} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={host ? 'ping 192.168.1.11' : ''} onChange={event => setLine(event.target.value)} onKeyDown={recall} /></form>
        </section>
      </div>

      {flight && flight.trip.steps.length > 0 && !busy && (
        <details className="lan-steps"><summary>What happened to the packet, step by step</summary><ol>{flight.trip.steps.map((step, i) => <li key={i}>{step}</li>)}{flight.trip.problem && <li className="bad">{flight.trip.problem}</li>}</ol></details>
      )}
    </div>
  )
}
