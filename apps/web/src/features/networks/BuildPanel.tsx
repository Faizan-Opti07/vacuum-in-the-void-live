import { X } from 'lucide-react'
import { useState, type FormEvent, type RefObject } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/shared/api'
import { useServerAction } from '@/shared/useServerData'
import { FirewallRules } from './FirewallRules'
import { isIPv4, linked, typeNames, type Connection, type Device, type NetworkInfo, type Topology } from './network'
import { Services } from './Services'

export type Change = (update: (current: Topology) => Topology) => void
interface Props {
  net: Topology
  token: string
  device?: Device
  cable?: Connection
  titleRef: RefObject<HTMLHeadingElement | null>
  /** The table is saving something. */
  busy: boolean
  /** The question before a device is removed is open. */
  asking: boolean
  setAsking: (open: boolean) => void
  change: Change
  rename: (network: NetworkInfo) => void
  say: (notice: string) => void
  connect: (from: string, to: string) => void
  removeCable: (id: string) => void
  removeDevice: (device: Device) => void
}

export function BuildPanel({ net, token, device, cable, titleRef, busy, asking, setAsking, change, rename, say, connect, removeCable, removeDevice }: Props) {
  if (cable) {
    const [from, to] = [cable.source_device_id, cable.target_device_id].map(end => net.devices.find(item => item.device_id === end)?.device_name)
    return <><h2 ref={titleRef} tabIndex={-1}>Cable</h2><p>{from} to {to}</p><button type="button" className="button danger-soft compact" disabled={busy} onClick={() => removeCable(cable.connection_id)}>Remove cable</button></>
  }
  if (!device) return <><h2 ref={titleRef} tabIndex={-1}>This network</h2><p>Select a device on the table to set its address, services or firewall rules.</p><NetworkSettings net={net} token={token} rename={rename} /></>

  return (
    <>
      <h2 ref={titleRef} tabIndex={-1}>{device.device_name}</h2>
      <DeviceFields key={`${device.device_id} ${device.device_name} ${device.ip_address}`} net={net} token={token} device={device} change={change} say={say} />
      {device.device_type === 'FIREWALL' && <FirewallRules key={device.device_id} net={net} token={token} device={device} change={change} />}
      {device.device_type !== 'FIREWALL' && device.device_type !== 'ROUTER' && <Services key={device.device_id} net={net} token={token} device={device} change={change} />}
      <Cables key={`cables ${device.device_id}`} net={net} device={device} busy={busy} connect={connect} removeCable={removeCable} />
      <div className="network-remove">
        {asking ? <>
          <p>Remove {device.device_name}? Its cables, services and rules go too, and so do the saved simulations that started or ended there.</p>
          <div><button type="button" className="button danger-soft compact" autoFocus disabled={busy} onClick={() => removeDevice(device)}>Remove</button><button type="button" className="button secondary compact" onClick={() => setAsking(false)}>Keep</button></div>
        </> : <button type="button" className="button danger-soft compact" onClick={() => setAsking(true)}>Remove {typeNames[device.device_type].toLowerCase()}</button>}
      </div>
    </>
  )
}

function NetworkSettings({ net, token, rename }: Pick<Props, 'net' | 'token' | 'rename'>) {
  const navigate = useNavigate()
  const { busy, error, run } = useServerAction()
  const [name, setName] = useState(net.network.name)
  const [asking, setAsking] = useState(false)
  const path = `/networks/${net.network.network_id}`
  function save(event: FormEvent) {
    event.preventDefault()
    void run('save', async () => rename(await api<NetworkInfo>(path, { method: 'PUT', token, body: { name: name.trim() } })))
  }
  return (
    <>
      <form className="net-form" onSubmit={save}>
        <label className="net-field"><span>Name of the network</span><input value={name} maxLength={100} required onChange={event => setName(event.target.value)} /></label>
        <button className="button secondary compact" disabled={busy !== null || !name.trim() || name.trim() === net.network.name}>Save name</button>
      </form>
      <div className="network-remove">
        {asking ? <>
          <p>Delete this network with all its devices, rules and saved simulations? This cannot be undone.</p>
          <div><button type="button" className="button danger-soft compact" autoFocus disabled={busy !== null} onClick={() => void run('delete', async () => { await api(path, { method: 'DELETE', token }); navigate('/networks') })}>Delete network</button><button type="button" className="button secondary compact" onClick={() => setAsking(false)}>Keep</button></div>
        </> : <button type="button" className="button danger-soft compact" onClick={() => setAsking(true)}>Delete network</button>}
      </div>
      {error && <p className="action-error" role="alert">{error}</p>}
    </>
  )
}

function DeviceFields({ net, token, device, change, say }: Pick<Props, 'net' | 'token' | 'change' | 'say'> & { device: Device }) {
  const { busy, error, run } = useServerAction()
  const [name, setName] = useState(device.device_name)
  const [ip, setIp] = useState(device.ip_address)
  const problem = !isIPv4(ip) ? 'Four numbers from 0 to 255, such as 10.0.0.5.' : net.devices.some(item => item !== device && item.ip_address === ip) ? 'Another device already has this address.' : ''
  const same = name.trim() === device.device_name && ip === device.ip_address
  function save(event: FormEvent) {
    event.preventDefault()
    if (problem || same || !name.trim()) return
    void run('save', async () => {
      const saved = await api<Device>(`/devices/${device.device_id}`, { method: 'PUT', token, body: { device_name: name.trim(), ip_address: ip } })
      const named = ip !== device.ip_address && net.firewall_rules.some(rule => [rule.source_cidr, rule.destination_cidr].includes(`${device.ip_address}/32`))
      change(current => ({ ...current, devices: current.devices.map(item => item.device_id === saved.device_id ? { ...item, device_name: saved.device_name, ip_address: saved.ip_address } : item) }))
      say(named ? `Saved. Some firewall rules still name the old address ${device.ip_address}.` : 'Saved.')
    })
  }
  return (
    <form className="net-form" onSubmit={save}>
      <div className="net-pair">
        <label className="net-field"><span>Name</span><input value={name} maxLength={50} required onChange={event => setName(event.target.value)} /></label>
        <label className="net-field"><span>IP address</span><input value={ip} inputMode="decimal" required aria-invalid={problem !== ''} aria-describedby={problem ? 'ip-problem' : undefined} onChange={event => setIp(event.target.value.trim())} /></label>
      </div>
      {problem && <p className="action-error" id="ip-problem">{problem}</p>}
      {!same && <button className="button secondary compact" disabled={busy !== null || problem !== '' || !name.trim()}>Save changes</button>}
      {error && <p className="action-error" role="alert">{error}</p>}
    </form>
  )
}

function Cables({ net, device, busy, connect, removeCable }: Pick<Props, 'net' | 'busy' | 'connect' | 'removeCable'> & { device: Device }) {
  const [to, setTo] = useState('')
  const ends = linked(device.device_id, net)
  const free = net.devices.filter(item => item !== device && !ends.some(end => end.device === item))
  const target = free.some(item => item.device_id === to) ? to : ''
  return (
    <section>
      <h3>Cables</h3>
      {ends.length ? <ul className="net-items">{ends.map(end => (
        <li key={end.connection.connection_id}><span>{end.device.device_name}</span><button type="button" className="net-icon" aria-label={`Remove the cable to ${end.device.device_name}`} disabled={busy} onClick={() => removeCable(end.connection.connection_id)}><X size={16} /></button></li>
      ))}</ul> : <p>Not connected to anything.</p>}
      {free.length > 0 && <div className="net-line">
        <label className="net-field"><span>Connect to</span><select value={target} onChange={event => setTo(event.target.value)}><option value="">Choose a device</option>{free.map(item => <option key={item.device_id} value={item.device_id}>{item.device_name}</option>)}</select></label>
        <button type="button" className="button secondary" disabled={busy || !target} onClick={() => connect(device.device_id, target)}>Connect</button>
      </div>}
    </section>
  )
}
