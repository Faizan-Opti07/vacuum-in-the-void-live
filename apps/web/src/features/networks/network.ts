import { onTable, type Point, type Shape } from '@/shared/network/table'

/* The learner's own networks: what the server stores, and the small rules the page needs before it asks the server. */

export type DeviceType = 'PC' | 'ROUTER' | 'FIREWALL' | 'SERVER' | 'DATABASE'
export type Protocol = 'TCP' | 'UDP'
export type Status = 'SECURE' | 'PROBED' | 'BLOCKED' | 'COMPROMISED' | 'PIVOT'
export type AttackType = 'PORT_SCAN' | 'BRUTE_FORCE' | 'EXPLOIT' | 'LATERAL_MOVE'
export type Outcome = 'BLOCKED' | 'REACHABLE_BUT_SECURE' | 'EXPLOIT_FAILED' | 'COMPROMISED'

export interface NetworkInfo { network_id: string; name: string; description: string | null; security_score: number | null; created_at: string }
export interface NetworkRow extends NetworkInfo { device_count: number }
export interface Device { device_id: string; device_name: string; device_type: DeviceType; ip_address: string; security_status: Status; pos_x: number; pos_y: number }
export interface Connection { connection_id: string; source_device_id: string; target_device_id: string; is_active: boolean }
export interface Service { service_id: string; device_id: string; port_number: number; protocol: Protocol; service_name: string; service_version: string; is_vulnerable: boolean; cve_id: string | null }
export interface Rule { rule_id: string; device_id: string; priority: number; source_cidr: string; destination_cidr: string; protocol: 'ANY' | 'ICMP' | Protocol; destination_port: number | null; action: 'ALLOW' | 'BLOCK' }
export interface Topology { network: NetworkInfo; devices: Device[]; connections: Connection[]; services: Service[]; firewall_rules: Rule[] }

export interface Step { step_number: number; device_name: string | null; action_taken: string; details: string }
export interface Stage { passed: boolean | null; reason?: string }
export interface AttackResult {
  simulation_id: string; created_at: string; attack_type: AttackType; final_result: Outcome
  stages: { reachability: Stage; applicability: Stage; preconditions: Stage }
  steps: Step[]
  path: Array<{ device_id: string }>
  blocked_at: { device_id: string } | null
  attacker: { device_id: string; device_name: string }
  target: { device_id: string; device_name: string }
  target_status_after: Status
  security_score: { score: number }
}
export interface SavedRun { simulation_id: string; attack_type: AttackType; final_result: Outcome; security_score: number | null; created_at: string; attacker_name: string; target_name: string }
export interface ScoreReport {
  score: number
  deductions: Array<{ points: number; reason: string }>
  recommendations: Array<{ id: number; severity: string; title: string; detail: string }>
}

export const WIDTH = 860
export const HEIGHT = 440
export const MOST_DEVICES = 20

/** The buttons above the table. `prefix` starts the name of a new device. */
export const palette = {
  outside: { type: 'PC', label: 'Outside PC', prefix: 'Outside', about: 'A computer on the internet. Attacks usually start here.' },
  pc: { type: 'PC', label: 'PC', prefix: 'PC', about: 'A computer inside your network.' },
  router: { type: 'ROUTER', label: 'Router', prefix: 'Router', about: 'Passes traffic on. Everything it gets goes through.' },
  firewall: { type: 'FIREWALL', label: 'Firewall', prefix: 'Firewall', about: 'Passes on only what its rules allow. Without rules it blocks everything.' },
  server: { type: 'SERVER', label: 'Server', prefix: 'Server', about: 'Runs services, such as a website.' },
  database: { type: 'DATABASE', label: 'Database', prefix: 'Database', about: 'Holds the data an attacker is after.' },
} as const satisfies Record<string, { type: DeviceType; label: string; prefix: string; about: string }>
export type PaletteKey = keyof typeof palette

export const typeNames: Record<DeviceType, string> = { PC: 'PC', ROUTER: 'Router', FIREWALL: 'Firewall', SERVER: 'Server', DATABASE: 'Database' }
/** A state is drawn only when something happened to the device. */
export const marks: Partial<Record<Status, { text: string; tone: 'red' | 'orange' | 'green' }>> = {
  PROBED: { text: 'was reached', tone: 'orange' },
  BLOCKED: { text: 'not reached', tone: 'green' },
  COMPROMISED: { text: 'taken over', tone: 'red' },
  PIVOT: { text: 'used to go further', tone: 'red' },
}
export const isTaken = (device: Device) => device.security_status === 'COMPROMISED' || device.security_status === 'PIVOT'

/* Addresses */

export function isIPv4(text: string) {
  const parts = text.split('.')
  return parts.length === 4 && parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}
export function isAddressRange(text: string) {
  const [ip, prefix, ...rest] = text.split('/')
  return !rest.length && isIPv4(ip) && (prefix === undefined || (/^\d{1,2}$/.test(prefix) && Number(prefix) <= 32))
}
/** Private addresses are inside; the server treats every other PC as somebody on the internet. */
export const isOutside = (ip: string) => !/^(10|127|192\.168|169\.254|172\.(1[6-9]|2\d|3[01]))\./.test(ip)
export const shapeOf = (device: Device): Shape => device.device_type === 'PC' ? (isOutside(device.ip_address) ? 'laptop' : 'pc') : device.device_type.toLowerCase() as Shape

export const ANYONE = '0.0.0.0/0'
/** Says "Web-1" instead of 10.0.0.5/32 where a device has that address. */
export function addressName(cidr: string, devices: Device[]) {
  if (cidr === ANYONE) return 'anyone'
  const ip = cidr.replace(/\/32$/, '')
  return devices.find(device => device.ip_address === ip)?.device_name ?? ip
}

/* New devices */

/** The first number that is not used yet: Server-1, Server-2. */
export function nextName(prefix: string, devices: Device[]) {
  const used = new Set(devices.map(device => device.device_name))
  let number = 1
  while (used.has(`${prefix}-${number}`)) number += 1
  return `${prefix}-${number}`
}
/** 203.0.113.x is reserved for examples, so it can never be a real computer. */
export function outsideAddress(devices: Device[]) {
  const used = new Set(devices.map(device => device.ip_address))
  for (let last = 10; last < 255; last += 1) if (!used.has(`203.0.113.${last}`)) return `203.0.113.${last}`
  return '198.51.100.10'
}
/** New devices from the internet go left and servers right, on the first free place. */
export function freeSpot(key: PaletteKey, taken: Point[]): Point {
  const columns = { outside: [90, 210], pc: [90, 210, 330], router: [330, 450], firewall: [450, 330, 570], server: [690, 570], database: [690, 780, 570] }[key]
  const spots = [...columns, 90, 210, 330, 450, 570, 690, 780].flatMap(x => [95, 215, 335].map(y => ({ x, y })))
  return spots.find(spot => taken.every(item => Math.hypot(item.x - spot.x, item.y - spot.y) > 95)) ?? { x: WIDTH / 2, y: HEIGHT / 2 }
}
/** Devices saved without a place, all at 0, 0, are spread over the table. Places beyond the edge move inside. */
export function placed(devices: Device[]): Device[] {
  const taken: Point[] = devices.filter(device => device.pos_x || device.pos_y).map(device => ({ x: device.pos_x, y: device.pos_y }))
  return devices.map(device => {
    if (device.pos_x || device.pos_y) { const { x, y } = onTable({ x: device.pos_x, y: device.pos_y }, WIDTH, HEIGHT); return { ...device, pos_x: x, pos_y: y } }
    const spot = freeSpot(device.device_type === 'PC' && isOutside(device.ip_address) ? 'outside' : device.device_type.toLowerCase() as PaletteKey, taken)
    taken.push(spot)
    return { ...device, pos_x: spot.x, pos_y: spot.y }
  })
}

/* Services. The server decides whether a weakness applies; this list must agree with its catalogue. */

export interface Weakness { name: string; fixed: string; needsLogin?: boolean }
export const weaknesses: Record<string, Weakness> = {
  'CVE-2021-41773': { name: 'Apache path traversal', fixed: '2.4.51' },
  'CVE-2021-42013': { name: 'Apache remote code execution', fixed: '2.4.51' },
  'CVE-2021-44228': { name: 'Log4Shell', fixed: '2.17.1' },
  'CVE-2017-0144': { name: 'EternalBlue', fixed: '3.1.1' },
  'CVE-2019-0708': { name: 'BlueKeep', fixed: '10.0' },
  'CVE-2014-0160': { name: 'Heartbleed', fixed: '1.0.1g' },
  'CVE-2018-15473': { name: 'OpenSSH user enumeration', fixed: '7.7' },
  'CVE-2022-22965': { name: 'Spring4Shell', fixed: '5.3.18' },
  'CVE-2020-1938': { name: 'Ghostcat', fixed: '9.0.31' },
  'CVE-2016-5195': { name: 'Dirty COW', fixed: '4.8.3', needsLogin: true },
}
export interface NewService { service_name: string; service_version: string; port_number: number; protocol: Protocol; cve_id: string | null }
const service = (service_name: string, service_version: string, port_number: number, cve_id: string | null = null, protocol: Protocol = 'TCP'): NewService => ({ service_name, service_version, port_number, protocol, cve_id })
export const readyServices: NewService[] = [
  service('Apache HTTP', '2.4.49', 80, 'CVE-2021-41773'),
  service('Log4j web app', '2.14.1', 8080, 'CVE-2021-44228'),
  service('SMB', '1.0', 445, 'CVE-2017-0144'),
  service('RDP', '6.1', 3389, 'CVE-2019-0708'),
  service('OpenSSL HTTPS', '1.0.1f', 443, 'CVE-2014-0160'),
  service('Spring web app', '5.3.17', 8081, 'CVE-2022-22965'),
  service('Apache HTTP', '2.4.62', 80),
  service('SSH', '9.6', 22),
  service('MySQL', '8.0', 3306),
  service('DNS', '9.18', 53, null, 'UDP'),
  service('FTP', '3.0', 21),
]

/* Attacks */

export const attacks: Record<AttackType, { name: string; about: string }> = {
  PORT_SCAN: { name: 'Port scan', about: 'Looks which services can be reached. Breaks nothing.' },
  EXPLOIT: { name: 'Exploit a weakness', about: 'Uses a known weakness (CVE) in a service of the target.' },
  BRUTE_FORCE: { name: 'Guess passwords', about: 'Tries many passwords on a login service such as SSH, RDP, FTP or MySQL.' },
  LATERAL_MOVE: { name: 'Move on from a taken device', about: 'Starts from a device that was already taken over and attacks the next one.' },
}

/** The result in one sentence. `routed` is false when no cables lead to the target. */
export function outcomeText(attack: AttackType, outcome: Outcome, routed = true): { text: string; tone: 'good' | 'warn' | 'bad' } {
  if (outcome === 'BLOCKED') return routed ? { text: 'The firewall stopped it', tone: 'good' } : { text: 'No way to reach the target', tone: 'warn' }
  if (outcome === 'COMPROMISED') return { text: 'The target was taken over', tone: 'bad' }
  if (outcome === 'EXPLOIT_FAILED') return { text: 'It got through, but the attack failed', tone: 'warn' }
  return attack === 'PORT_SCAN' ? { text: 'The scan reached the target', tone: 'warn' } : { text: 'It got through, but found nothing to use', tone: 'warn' }
}

/** The devices the packet passed, up to the firewall that stopped it. */
export function travelled({ path, blocked_at: stop, attacker }: Pick<AttackResult, 'path' | 'blocked_at' | 'attacker'>): string[] {
  const ids = path.map(item => item.device_id)
  if (!ids.length) return [attacker.device_id]
  const end = stop ? ids.indexOf(stop.device_id) : -1
  return end < 0 ? ids : ids.slice(0, end + 1)
}
/** Whether a cable lies on that way. */
export const onWay = (cable: Connection, way: string[]) => way.some((id, i) => i > 0 && [cable.source_device_id, cable.target_device_id].every(end => end === id || end === way[i - 1]))

export const linked = (id: string, topology: Topology) => topology.connections.filter(item => item.source_device_id === id || item.target_device_id === id)
  .map(connection => ({ connection, device: topology.devices.find(item => item.device_id === (connection.source_device_id === id ? connection.target_device_id : connection.source_device_id))! }))

/* The example a learner can start from: nothing protects it. */

export const example = {
  description: 'A web server and a database, open to the whole internet. Put a firewall between the router and the servers, then allow only what customers need.',
  devices: [
    { device_name: 'Attacker', device_type: 'PC', ip_address: '203.0.113.66', pos_x: 90, pos_y: 110 },
    { device_name: 'Customer', device_type: 'PC', ip_address: '198.51.100.20', pos_x: 90, pos_y: 310 },
    { device_name: 'Router', device_type: 'ROUTER', ip_address: '10.0.0.1', pos_x: 290, pos_y: 210 },
    { device_name: 'Web server', device_type: 'SERVER', ip_address: '10.0.0.5', pos_x: 690, pos_y: 110 },
    { device_name: 'Database', device_type: 'DATABASE', ip_address: '10.0.0.6', pos_x: 690, pos_y: 310 },
  ],
  /** Device numbers in the list above. */
  cables: [[0, 2], [1, 2], [2, 3], [2, 4]],
  services: [
    { on: 3, ...readyServices[0] },
    { on: 3, ...readyServices[7] },
    { on: 4, ...readyServices[2] },
  ],
} as const
