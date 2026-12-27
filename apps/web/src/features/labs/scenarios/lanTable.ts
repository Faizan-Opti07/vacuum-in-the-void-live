import { connect, createDevice, exampleLan, kinds, MOST_DEVICES, prefixes, removeDevice, startLan, type Device, type DeviceKind, type Lan } from './lan'

/* Every change of the network table as a small action, so that two learners can build one network. See dmz.ts. */

type Field = 'name' | 'gateway' | 'dns' | 'recordName' | 'recordIp'
export type LanAction =
  | { do: 'add'; kind: DeviceKind; id: string; x: number; y: number }
  | { do: 'move'; id: string; x: number; y: number }
  | { do: 'text'; id: string; field: Field; value: string }
  | { do: 'service'; id: string; service: 'web' | 'dnsOn'; on: boolean }
  | { do: 'port'; id: string; port: number; ip?: string; prefix?: number }
  | { do: 'connect'; from: string; to: string }
  | { do: 'remove'; id: string }
  | { do: 'load'; what: 'start' | 'example' }
  | { do: 'run'; id: string; line: string }

export const LAN_WIDTH = 760
export const LAN_HEIGHT = 400
const longest: Record<Field, number> = { name: 14, gateway: 40, dns: 40, recordName: 60, recordIp: 40 }
export const newDeviceId = (kind: DeviceKind) => `${kind}-${Math.random().toString(36).slice(2, 10)}`

const isId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,40}$/.test(value)
const isPlace = (x: unknown, y: unknown) => typeof x === 'number' && typeof y === 'number' && x >= 0 && x <= LAN_WIDTH && y >= 0 && y <= LAN_HEIGHT

export function readLan(body: Record<string, unknown>): LanAction | null {
  const { do: what, id, kind, x, y, field, value, service, on, port, ip, prefix, from, to, line } = body
  switch (what) {
    case 'load': return body.what === 'start' || body.what === 'example' ? { do: what, what: body.what } : null
    case 'connect': return isId(from) && isId(to) ? { do: what, from, to } : null
  }
  if (!isId(id)) return null
  switch (what) {
    case 'add': return typeof kind === 'string' && Object.hasOwn(kinds, kind) && isPlace(x, y) ? { do: what, kind: kind as DeviceKind, id, x: x as number, y: y as number } : null
    case 'move': return isPlace(x, y) ? { do: what, id, x: x as number, y: y as number } : null
    case 'text': return typeof field === 'string' && Object.hasOwn(longest, field) && typeof value === 'string' && value.length <= longest[field as Field] ? { do: what, id, field: field as Field, value } : null
    case 'service': return (service === 'web' || service === 'dnsOn') && typeof on === 'boolean' ? { do: what, id, service, on } : null
    case 'port':
      if (!Number.isInteger(port) || (ip !== undefined && (typeof ip !== 'string' || ip.length > 40)) || (prefix !== undefined && !prefixes.includes(prefix as number))) return null
      return { do: what, id, port: port as number, ...(ip === undefined ? {} : { ip: ip as string }), ...(prefix === undefined ? {} : { prefix: prefix as number }) }
    case 'remove': return { do: what, id }
    case 'run': return typeof line === 'string' && line.length <= 300 ? { do: what, id, line } : null
    default: return null
  }
}

export function changeLan(lan: Lan, action: LanAction): Lan {
  const edit = (id: string, change: (device: Device) => Partial<Device>): Lan =>
    lan.devices.some(item => item.id === id) ? { ...lan, devices: lan.devices.map(item => item.id === id ? { ...item, ...change(item) } : item) } : lan
  switch (action.do) {
    case 'add':
      if (lan.devices.length >= MOST_DEVICES || lan.devices.some(item => item.id === action.id)) return lan
      return { ...lan, devices: [...lan.devices, createDevice(action.kind, lan.devices, action.x, action.y, action.id)] }
    case 'move': return edit(action.id, () => ({ x: action.x, y: action.y }))
    case 'text': return edit(action.id, device => action.field === 'recordName' ? { record: { ...device.record, name: action.value } } : action.field === 'recordIp' ? { record: { ...device.record, ip: action.value } } : { [action.field]: action.value })
    case 'service': return edit(action.id, () => ({ [action.service]: action.on }))
    case 'port': return edit(action.id, device => ({ ports: device.ports.map((port, i) => i === action.port ? { ip: action.ip ?? port.ip, prefix: action.prefix ?? port.prefix } : port) }))
    case 'connect': return [action.from, action.to].every(id => lan.devices.some(item => item.id === id)) ? connect(lan, action.from, action.to).lan : lan
    case 'remove': return lan.cables.some(item => item.id === action.id) ? { ...lan, cables: lan.cables.filter(item => item.id !== action.id) } : removeDevice(lan, action.id)
    case 'load': return action.what === 'example' ? exampleLan() : startLan()
    case 'run': return lan
  }
}
