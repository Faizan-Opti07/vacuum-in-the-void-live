import { calcSubnet, ipToInt } from './network'

/* The live firewall: who sends what, and what the rules do with it. No clock and no chance in here. */

export type Verdict = 'allow' | 'deny'
export interface WallRule { id: number; action: Verdict; from: string; to: string; port: string }
export interface Wall { rules: WallRule[]; policy: Verdict; nextId: number }

export const SHOP = '10.0.1.10'
export const DATABASE = '10.0.2.20'
export const ADMIN = '10.0.9.5'
export const OFFICE = '10.0.5.23'

export const wallNodes = {
  customers: { name: 'Customers', address: '203.0.113.0/24', side: 'out' },
  guesser: { name: 'Password guesser', address: '198.51.100.23', side: 'out' },
  scanner: { name: 'Port scanner', address: '198.51.100.77', side: 'out' },
  flood: { name: 'Flood bot', address: '192.0.2.50', side: 'out' },
  outside: { name: 'Other servers', address: 'Internet', side: 'out' },
  shop: { name: 'Shop server', address: SHOP, side: 'in' },
  database: { name: 'Database', address: DATABASE, side: 'in' },
  admin: { name: 'Admin PC', address: ADMIN, side: 'in' },
  office: { name: 'Office PC', address: OFFICE, side: 'in' },
} as const
export type NodeId = keyof typeof wallNodes

export interface Traffic { id: string; label: string; start: NodeId; end: NodeId; from: string[]; to: string; ports: number[]; want: Verdict }
export const traffic: Traffic[] = [
  { id: 'shopping', label: 'Customer opens the shop', start: 'customers', end: 'shop', from: ['203.0.113.14', '203.0.113.27', '203.0.113.88'], to: SHOP, ports: [443], want: 'allow' },
  { id: 'admin', label: 'Admin logs in with SSH', start: 'admin', end: 'shop', from: [ADMIN], to: SHOP, ports: [22], want: 'allow' },
  { id: 'query', label: 'Shop asks its database', start: 'shop', end: 'database', from: [SHOP], to: DATABASE, ports: [5432], want: 'allow' },
  { id: 'staff', label: 'Office opens a website', start: 'office', end: 'outside', from: [OFFICE], to: '203.0.113.200', ports: [443], want: 'allow' },
  { id: 'guessing', label: 'Password guessing on SSH', start: 'guesser', end: 'shop', from: ['198.51.100.23'], to: SHOP, ports: [22], want: 'deny' },
  { id: 'scan', label: 'Scan for open ports', start: 'scanner', end: 'shop', from: ['198.51.100.77'], to: SHOP, ports: [23, 445, 3389], want: 'deny' },
  { id: 'steal', label: 'Stranger tries the database', start: 'scanner', end: 'database', from: ['198.51.100.77'], to: DATABASE, ports: [5432], want: 'deny' },
  { id: 'flooding', label: 'Flood of fake requests', start: 'flood', end: 'shop', from: ['192.0.2.50'], to: SHOP, ports: [443], want: 'deny' },
  { id: 'beacon', label: 'Infected PC calls its owner', start: 'office', end: 'outside', from: [OFFICE], to: '198.51.100.200', ports: [4444], want: 'deny' },
]

export interface Packet { number: number; kind: Traffic; from: string; to: string; port: number }
/** The order repeats, so both learners of a team room see the same kinds of traffic. */
const order = ['shopping', 'flooding', 'guessing', 'shopping', 'admin', 'scan', 'flooding', 'query', 'shopping', 'beacon', 'guessing', 'staff', 'flooding', 'steal', 'shopping', 'scan']
export function packetAt(number: number): Packet {
  const kind = traffic.find(item => item.id === order[number % order.length])!
  return { number, kind, from: kind.from[number % kind.from.length], to: kind.to, port: kind.ports[Math.floor(number / 3) % kind.ports.length] }
}

export const startWall = (): Wall => ({ rules: [{ id: 1, action: 'allow', from: 'any', to: 'any', port: '22' }], policy: 'allow', nextId: 2 })

/** "any", an address or a range such as 10.0.5.0/24. Returns null when it is none of these. */
export function readAddress(value: string) {
  const text = value.trim().toLowerCase()
  if (text === 'any') return 'any'
  const [ip, prefix, ...rest] = text.split('/')
  if (rest.length || ipToInt(ip) === null) return null
  if (prefix === undefined || prefix === '32') return ip
  if (!/^\d{1,2}$/.test(prefix) || Number(prefix) > 32) return null
  return prefix === '0' ? 'any' : `${calcSubnet(ip, Number(prefix))!.network}/${prefix}`
}
export function readPort(value: string) {
  const text = value.trim().toLowerCase().replace(/\/tcp$/, '')
  if (text === 'any') return 'any'
  return /^\d{1,5}$/.test(text) && Number(text) >= 1 && Number(text) <= 65535 ? String(Number(text)) : null
}

function covers(range: string, ip: string) {
  if (range === 'any' || range === ip) return true
  const [network, prefix] = range.split('/')
  return prefix !== undefined && calcSubnet(ip, Number(prefix))?.network === network
}
export type Address = Pick<Packet, 'from' | 'to' | 'port'>

/** First match wins. Without a match the default policy decides. */
export function decide(wall: Wall, packet: Address): { verdict: Verdict; rule: number | null } {
  const index = wall.rules.findIndex(rule => covers(rule.from, packet.from) && covers(rule.to, packet.to) && (rule.port === 'any' || Number(rule.port) === packet.port))
  return index === -1 ? { verdict: wall.policy, rule: null } : { verdict: wall.rules[index].action, rule: index + 1 }
}

/** Every kind of traffic with what happens to it now. */
export function judge(wall: Wall) {
  return traffic.map(kind => {
    const verdicts = kind.from.flatMap(from => kind.ports.map(port => decide(wall, { from, to: kind.to, port }).verdict))
    return { kind, right: verdicts.every(verdict => verdict === kind.want) }
  })
}

export function wallEvents(wall: Wall) {
  const right = new Set(judge(wall).filter(item => item.right).map(item => item.kind.id))
  return [
    ...(['admin', 'guessing', 'shopping'].every(id => right.has(id)) ? ['wall:ssh'] : []),
    ...(['shopping', 'flooding'].every(id => right.has(id)) ? ['wall:flood'] : []),
  ]
}
export const wallIsRight = (wall: Wall) => judge(wall).every(item => item.right)
