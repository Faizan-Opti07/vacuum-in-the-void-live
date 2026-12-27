import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '@/shared/api'
import { useServerAction } from '@/shared/useServerData'
import type { Change } from './BuildPanel'
import { addressName, ANYONE, isAddressRange, type Device, type Protocol, type Rule, type Topology } from './network'

const OTHER = 'other'
const traffic = (rule: Rule) => rule.destination_port ? `${rule.protocol} ${rule.destination_port}` : rule.protocol === 'ANY' ? 'everything' : rule.protocol === 'ICMP' ? 'ping' : `all ${rule.protocol}`

export function FirewallRules({ net, token, device, change }: { net: Topology; token: string; device: Device; change: Change }) {
  const { busy, error, run } = useServerAction()
  const rules = net.firewall_rules.filter(item => item.device_id === device.device_id).sort((a, b) => a.priority - b.priority)
  const replace = (own: Rule[]) => change(current => ({ ...current, firewall_rules: [...current.firewall_rules.filter(item => item.device_id !== device.device_id), ...own] }))
  const text = (rule: Rule) => `${rule.action === 'ALLOW' ? 'Allow' : 'Block'} ${traffic(rule)} from ${addressName(rule.source_cidr, net.devices)} to ${addressName(rule.destination_cidr, net.devices)}`

  // The buttons travel with their rule, so the focus has to follow.
  const focusOn = useRef('')
  useEffect(() => {
    if (busy || !focusOn.current) return
    const [up, down] = ['up', 'down'].map(way => document.getElementById(`${way}-${focusOn.current.slice(3)}`) as HTMLButtonElement | null)
    const wanted = focusOn.current.startsWith('up ') ? [up, down] : [down, up]
    wanted.find(button => button && !button.disabled)?.focus()
    focusOn.current = ''
  }, [busy])

  function shift(index: number, step: 1 | -1) {
    const order = rules.map(item => item.rule_id)
    const [id] = order.splice(index, 1)
    order.splice(index + step, 0, id)
    focusOn.current = `${step < 0 ? 'up ' : 'dn '}${id}`
    void run('order', async () => replace(await api<Rule[]>(`/devices/${device.device_id}/rules/reorder`, { method: 'PUT', token, body: { order } })))
  }
  function remove(rule: Rule) {
    void run('remove', async () => {
      await api(`/rules/${rule.rule_id}`, { method: 'DELETE', token })
      replace(rules.filter(item => item !== rule))
    })
  }

  return (
    <section>
      <h3>Firewall rules</h3>
      <p>Read from the top; the first rule that fits decides. What fits no rule is blocked. Answers to allowed traffic come back by themselves.</p>
      {rules.length > 0 && <ol className="net-items net-rules">{rules.map((rule, i) => (
        <li key={rule.rule_id}>
          <code>{rule.priority}</code>
          <span><b className={rule.action === 'ALLOW' ? 'allow' : 'block'}>{rule.action === 'ALLOW' ? 'Allow' : 'Block'}</b> {traffic(rule)}<small>{addressName(rule.source_cidr, net.devices)} to {addressName(rule.destination_cidr, net.devices)}</small></span>
          <button type="button" className="net-icon" id={`up-${rule.rule_id}`} aria-label={`Move up: ${text(rule)}`} disabled={busy !== null || i === 0} onClick={() => shift(i, -1)}><ArrowUp size={16} /></button>
          <button type="button" className="net-icon" id={`down-${rule.rule_id}`} aria-label={`Move down: ${text(rule)}`} disabled={busy !== null || i === rules.length - 1} onClick={() => shift(i, 1)}><ArrowDown size={16} /></button>
          <button type="button" className="net-icon" aria-label={`Remove: ${text(rule)}`} disabled={busy !== null} onClick={() => remove(rule)}><X size={16} /></button>
        </li>
      ))}</ol>}
      <NewRule net={net} device={device} busy={busy !== null} save={body => run('add', async () => { const saved = await api<Rule>(`/devices/${device.device_id}/rules`, { method: 'POST', token, body }); replace([...rules, saved]) })} />
      {error && <p className="action-error" role="alert">{error}</p>}
    </section>
  )
}

function NewRule({ net, device, busy, save }: { net: Topology; device: Device; busy: boolean; save: (body: Omit<Rule, 'rule_id' | 'device_id' | 'priority'>) => Promise<void> }) {
  const [action, setAction] = useState<Rule['action']>('ALLOW')
  const [source, setSource] = useState(ANYONE)
  const [target, setTarget] = useState(() => { const server = net.devices.find(item => item.device_type === 'SERVER') ?? net.devices.find(item => item.device_type === 'DATABASE'); return server ? server.device_id : ANYONE })
  const [ranges, setRanges] = useState({ source: '', target: '' })
  const [kind, setKind] = useState('ANY')
  const [protocol, setProtocol] = useState<Protocol>('TCP')
  const [port, setPort] = useState('')

  const devices = net.devices.filter(item => item !== device)
  const services = net.services.filter(item => item.device_id === target)
  // A service of the device that was chosen before is not on the list any more.
  const what = ['ANY', 'ICMP', OTHER].includes(kind) || services.some(item => item.service_id === kind) ? kind : 'ANY'
  const cidr = (value: string, range: string) => value === OTHER ? range.trim() : devices.find(item => item.device_id === value)?.ip_address ?? ANYONE
  const bad = (['source', 'target'] as const).filter(end => (end === 'source' ? source : target) === OTHER && !isAddressRange(ranges[end].trim()))

  function submit(event: FormEvent) {
    event.preventDefault()
    if (bad.length) return
    const service = services.find(item => item.service_id === what)
    void save({
      action, source_cidr: cidr(source, ranges.source), destination_cidr: cidr(target, ranges.target),
      ...(service ? { protocol: service.protocol, destination_port: service.port_number } : what === OTHER ? { protocol, destination_port: port ? Number(port) : null } : { protocol: what as 'ANY' | 'ICMP', destination_port: null }),
    })
  }
  const end = (label: string, value: string, set: (value: string) => void, name: 'source' | 'target') => (
    <div>
      <label className="net-field"><span>{label}</span><select value={value} onChange={event => set(event.target.value)}><option value={ANYONE}>Anyone</option>{devices.map(item => <option key={item.device_id} value={item.device_id}>{item.device_name}</option>)}<option value={OTHER}>Another address</option></select></label>
      {value === OTHER && <label className="net-field"><span>Address or range</span><input value={ranges[name]} placeholder="10.0.0.0/24" required aria-invalid={ranges[name] !== '' && bad.includes(name)} onChange={event => setRanges(current => ({ ...current, [name]: event.target.value }))} /></label>}
    </div>
  )

  return (
    <form className="net-form" onSubmit={submit}>
      <h4>New rule</h4>
      <div className="net-pair">
        <label className="net-field"><span>Action</span><select value={action} onChange={event => setAction(event.target.value as Rule['action'])}><option value="ALLOW">Allow</option><option value="BLOCK">Block</option></select></label>
        <label className="net-field"><span>Traffic</span><select value={what} onChange={event => setKind(event.target.value)}>
          <option value="ANY">Everything</option>
          {services.map(item => <option key={item.service_id} value={item.service_id}>{item.service_name} ({item.protocol} {item.port_number})</option>)}
          <option value="ICMP">Ping (ICMP)</option>
          <option value={OTHER}>Another port</option>
        </select></label>
      </div>
      {what === OTHER && <div className="net-pair">
        <label className="net-field"><span>Protocol</span><select value={protocol} onChange={event => setProtocol(event.target.value as Protocol)}><option>TCP</option><option>UDP</option></select></label>
        <label className="net-field"><span>Port, empty for all</span><input type="number" min={1} max={65535} value={port} onChange={event => setPort(event.target.value)} /></label>
      </div>}
      <div className="net-pair">{end('From', source, setSource, 'source')}{end('To', target, setTarget, 'target')}</div>
      {bad.some(name => ranges[name] !== '') && <p className="action-error">Use an address such as 10.0.0.5, or a range such as 10.0.0.0/24.</p>}
      <button className="button secondary compact" disabled={busy || bad.length > 0}>Add rule</button>
    </form>
  )
}
