import { calcSubnet, ipToInt } from './network'

/*
 * A small network simulator in the style of Packet Tracer. It follows the real rules: a switch
 * passes traffic inside one network, a router between networks, and a reply needs a way back too.
 * No drawing here, so every rule can be tested.
 */

export type DeviceKind = 'pc' | 'laptop' | 'switch' | 'router' | 'server'
/** One network socket. `ip` is empty until it is set. */
export interface Port { ip: string; prefix: number }
export interface Device {
  id: string
  kind: DeviceKind
  name: string
  x: number
  y: number
  ports: Port[]
  /** Where to send traffic for other networks. On a router this is its default route. */
  gateway: string
  dns: string
  /** Services, only used by servers. */
  web: boolean
  dnsOn: boolean
  record: { name: string; ip: string }
}
export interface Cable { id: string; a: { device: string; port: number }; b: { device: string; port: number } }
export interface Lan { devices: Device[]; cables: Cable[] }

export const kinds: Record<DeviceKind, { label: string; prefix: string; ports: number; about: string }> = {
  pc: { label: 'PC', prefix: 'PC', ports: 1, about: 'A desktop computer with one network socket.' },
  laptop: { label: 'Laptop', prefix: 'Laptop', ports: 1, about: 'Works exactly like a PC.' },
  switch: { label: 'Switch', prefix: 'Switch', ports: 8, about: 'Joins devices of one network. It needs no IP address here.' },
  router: { label: 'Router', prefix: 'Router', ports: 3, about: 'Joins different networks. Each port has its own IP address.' },
  server: { label: 'Server', prefix: 'Server', ports: 1, about: 'Offers services such as a website or DNS.' },
}
export const portName = (device: Device, port: number) => device.kind === 'router' ? `Gig0/${port}` : device.kind === 'switch' ? `Fa0/${port + 1}` : 'Ethernet'
export const prefixes = [8, 16, 24, 25, 26, 27, 28, 29, 30]
export const MOST_DEVICES = 16

/** Without an `id` it gets a new one. In a team room both browsers must use the same. */
export function createDevice(kind: DeviceKind, devices: Device[], x: number, y: number, id?: string): Device {
  let number = 1
  while (devices.some(item => item.name === `${kinds[kind].prefix}${number}`)) number++
  const name = `${kinds[kind].prefix}${number}`
  return { id: id ?? `${name}-${Date.now().toString(36)}`, kind, name, x, y, ports: Array.from({ length: kinds[kind].ports }, () => ({ ip: '', prefix: 24 })), gateway: '', dns: '', web: false, dnsOn: false, record: { name: 'intranet.local', ip: '' } }
}

/** What the learner starts with: the devices of one small office, not connected yet. */
export function startLan(): Lan {
  const devices: Device[] = []
  for (const [kind, x, y] of [['switch', 270, 105], ['pc', 130, 275], ['pc', 410, 275]] as const) devices.push(createDevice(kind, devices, x, y, `${kind}-${devices.length}`))
  return { devices, cables: [] }
}

/** Two networks, a router and a server, all working. */
export function exampleLan(): Lan {
  const devices: Device[] = []
  const add = (kind: DeviceKind, x: number, y: number, ports: string[] = [], extra: Partial<Device> = {}) => {
    const device = { ...createDevice(kind, devices, x, y, `${kind}-${devices.length}`), ...extra }
    ports.forEach((ip, i) => { device.ports[i] = { ip, prefix: 24 } })
    devices.push(device)
    return device
  }
  const router = add('router', 380, 75, ['192.168.1.1', '192.168.2.1'])
  const left = add('switch', 200, 180)
  const right = add('switch', 560, 180)
  const office = { gateway: '192.168.1.1', dns: '192.168.2.10' }
  const pc1 = add('pc', 100, 320, ['192.168.1.10'], office)
  const pc2 = add('pc', 290, 320, ['192.168.1.11'], office)
  const server = add('server', 470, 320, ['192.168.2.10'], { gateway: '192.168.2.1', dns: '192.168.2.10', web: true, dnsOn: true, record: { name: 'intranet.local', ip: '192.168.2.10' } })
  const laptop = add('laptop', 660, 320, ['192.168.2.20'], { gateway: '192.168.2.1', dns: '192.168.2.10' })
  let lan: Lan = { devices, cables: [] }
  for (const [a, b] of [[router, left], [router, right], [left, pc1], [left, pc2], [right, server], [right, laptop]]) lan = connect(lan, a.id, b.id).lan
  return lan
}

/* Cables ------------------------------------------------------------- */
const ends = (cable: Cable) => [cable.a, cable.b]
export const cableAt = (lan: Lan, device: string, port: number) => lan.cables.find(cable => ends(cable).some(end => end.device === device && end.port === port))
const find = (lan: Lan, id: string) => lan.devices.find(device => device.id === id)!

export function connect(lan: Lan, from: string, to: string): { lan: Lan; error?: string } {
  if (from === to) return { lan, error: 'Choose a second, different device.' }
  const free = (id: string) => find(lan, id).ports.findIndex((_, port) => !cableAt(lan, id, port))
  if (lan.cables.some(cable => ends(cable).every(end => end.device === from || end.device === to))) return { lan, error: 'These two are already connected.' }
  for (const id of [from, to]) if (free(id) === -1) return { lan, error: `${find(lan, id).name} has no free port. ${kinds[find(lan, id).kind].ports === 1 ? 'Connect it to a switch instead.' : ''}`.trim() }
  return { lan: { ...lan, cables: [...lan.cables, { id: `${from}:${to}`, a: { device: from, port: free(from) }, b: { device: to, port: free(to) } }] } }
}

export const removeDevice = (lan: Lan, id: string): Lan => ({ devices: lan.devices.filter(item => item.id !== id), cables: lan.cables.filter(cable => !ends(cable).some(end => end.device === id)) })

/* Addresses ---------------------------------------------------------- */
const sameNetwork = (a: string, b: string, prefix: number) => {
  const [left, right] = [calcSubnet(a, prefix), calcSubnet(b, prefix)]
  return left !== null && right !== null && left.network === right.network
}

/** Why an address cannot be used, or null when it is fine. */
export function addressProblem(ip: string, prefix: number): string | null {
  if (!ip) return 'no IP address yet'
  const range = calcSubnet(ip, prefix)
  if (!range || ipToInt(ip) === null) return `${ip} is not a valid IP address`
  if (ip === range.network) return `${ip} is the name of the network, so no device can use it`
  if (ip === range.broadcast) return `${ip} is the broadcast address, so no device can use it`
  return null
}

/* Sending ------------------------------------------------------------ */
export interface Trip {
  ok: boolean
  /** Device ids, in the order the packet visits them. */
  path: string[]
  steps: string[]
  /** What went wrong, in plain words. */
  problem?: string
}

/** Follows cables and switches from one port until the port with `ip` is found. */
function reach(lan: Lan, device: string, port: number, ip: string) {
  const first = cableAt(lan, device, port)
  if (!first) return { found: [], cabled: false }
  const found: Array<{ device: string; port: number; path: string[] }> = []
  const seen = new Set([device])
  const queue = [{ cable: first, from: device, path: [] as string[] }]
  while (queue.length) {
    const { cable, from, path } = queue.shift()!
    const end = cable.a.device === from ? cable.b : cable.a
    if (seen.has(end.device)) continue
    seen.add(end.device)
    const next = find(lan, end.device)
    if (next.kind === 'switch') {
      for (const out of lan.cables) if (out !== cable && ends(out).some(item => item.device === next.id)) queue.push({ cable: out, from: next.id, path: [...path, next.id] })
    } else if (next.ports[end.port].ip === ip) found.push({ ...end, path: [...path, next.id] })
  }
  return { found, cabled: true }
}

function oneWay(lan: Lan, fromId: string, target: string): Trip {
  const start = find(lan, fromId)
  const path = [fromId]
  const steps: string[] = []
  const fail = (problem: string): Trip => ({ ok: false, path, steps, problem })
  let here = start
  for (let hop = 0; hop < 8; hop++) {
    if (here.ports.some(port => port.ip === target)) return { ok: true, path, steps }
    // Which port, and who is next: the target itself, or the router on the way.
    let out = here.ports.findIndex(port => !addressProblem(port.ip, port.prefix) && sameNetwork(port.ip, target, port.prefix))
    let next = target
    if (out === -1) {
      const own = here.ports.find(port => port.ip)
      if (here.kind !== 'router') {
        const problem = addressProblem(here.ports[0].ip, here.ports[0].prefix)
        if (problem) return fail(`${here.name}: ${problem}.`)
      } else if (!own) return fail(`${here.name} has no IP address on any port.`)
      if (!here.gateway) return fail(here.kind === 'router' ? `${here.name} has no port in the network of ${target}, so it does not know where to send this.` : `${target} is in another network and ${here.name} has no default gateway.`)
      next = here.gateway
      out = here.ports.findIndex(port => !addressProblem(port.ip, port.prefix) && sameNetwork(port.ip, next, port.prefix))
      if (out === -1) return fail(`The gateway ${next} is not in the same network as ${here.name}.`)
      steps.push(`${here.name}: ${target} is in another network, so the packet goes to the gateway ${next}.`)
    } else if (here.kind === 'router') steps.push(`${here.name}: ${target} belongs to the network on ${portName(here, out)}, so the packet leaves there.`)
    else steps.push(`${here.name}: ${target} is in my own network, so I can send it directly.`)

    const { found, cabled } = reach(lan, here.id, out, next)
    if (!cabled) return fail(`${here.name} has no cable in ${portName(here, out)}.`)
    steps.push(`${here.name} asks everyone nearby (ARP): who has ${next}?`)
    if (!found.length) return fail(`Nobody answered for ${next}. Check the cables and that address.`)
    if (found.length > 1) return fail(`Two devices use ${next}: ${found.map(item => find(lan, item.device).name).join(' and ')}. Every address must be unique.`)
    const arrived = find(lan, found[0].device)
    for (const id of found[0].path.slice(0, -1)) steps.push(`${find(lan, id).name} passes the packet on by its MAC address.`)
    path.push(...found[0].path)
    if (next !== target && arrived.kind !== 'router') return fail(`${arrived.name} is set as the gateway, but only a router can pass packets on.`)
    here = arrived
  }
  return fail('The packet went round in circles and was dropped (TTL expired).')
}

/** A packet there and its reply back. Both ways have to work. */
export function send(lan: Lan, from: string, target: string): Trip & { stage: 'request' | 'reply' } {
  if (ipToInt(target) === null) return { ok: false, path: [from], steps: [], problem: `${target} is not a valid IP address.`, stage: 'request' }
  const there = oneWay(lan, from, target)
  if (!there.ok) return { ...there, stage: 'request' }
  const start = find(lan, from)
  const end = there.path[there.path.length - 1]
  if (end === from) return { ...there, stage: 'request' }
  // The sender uses the address of the port it sent from.
  const source = start.ports.find(port => port.ip && (sameNetwork(port.ip, target, port.prefix) || sameNetwork(port.ip, start.gateway, port.prefix)))!.ip
  const back = oneWay(lan, end, source)
  if (!back.ok) return { ok: false, path: there.path, steps: [...there.steps, ...back.steps], problem: `The packet arrived, but the reply got lost. ${back.problem}`, stage: 'reply' }
  return { ok: true, path: there.path, steps: [...there.steps, `${find(lan, end).name} received it and sent a reply back.`], stage: 'reply' }
}

/* The command prompt ------------------------------------------------- */
export interface CommandResult { lines: string[]; ok: boolean; trip?: Trip; event?: string; page?: string }

const cleanName = (name: string) => name.trim().toLowerCase().replace(/\.$/, '')

/** Turns a name into an address by asking the DNS server that is set on the device. */
function resolve(lan: Lan, from: Device, name: string): { ip?: string; problem?: string; trip?: Trip } {
  if (!from.dns) return { problem: `${from.name} has no DNS server set, so it cannot look up names.` }
  const trip = send(lan, from.id, from.dns)
  if (!trip.ok) return { problem: `The DNS server ${from.dns} cannot be reached. ${trip.problem}`, trip }
  const server = find(lan, trip.path[trip.path.length - 1])
  if (server.kind !== 'server' || !server.dnsOn) return { problem: `${server.name} answered, but its DNS service is off.`, trip }
  if (cleanName(server.record.name) !== cleanName(name) || !server.record.ip) return { problem: `${server.name} has no DNS record for ${name}.`, trip }
  return { ip: server.record.ip, trip }
}

const crossesRouter = (lan: Lan, path: string[]) => path.slice(1, -1).some(id => find(lan, id).kind === 'router')

export const promptHelp = ['ipconfig               show the addresses of this device', 'ping <ip or name>      test if another device answers', 'tracert <ip or name>   show the routers on the way', 'nslookup <name>        ask the DNS server for an address', 'curl http://<name>     open a web page', 'clear                  empty this window']

export function runCommand(lan: Lan, deviceId: string, line: string): CommandResult {
  const device = find(lan, deviceId)
  const [command = '', ...rest] = line.trim().split(/\s+/)
  const argument = rest.find(item => !item.startsWith('-')) ?? ''
  const fail = (text: string, trip?: Trip): CommandResult => ({ lines: [text], ok: false, trip })
  const needs = (text: string) => fail(`Usage: ${text}`)
  const lookup = (value: string) => /^[\d.]+$/.test(value) ? { ip: value } : resolve(lan, device, value)

  switch (command.toLowerCase()) {
    case '': return { lines: [], ok: true }
    case 'help': case '?': return { lines: promptHelp, ok: true }
    case 'hostname': return { lines: [device.name], ok: true }
    case 'ipconfig': case 'ifconfig': case 'ip':
      return { ok: true, lines: device.ports.flatMap((port, i) => [`${portName(device, i)}`, `   IPv4 address . . . : ${port.ip || 'not set'}`, `   Subnet mask  . . . : ${port.ip ? calcSubnet('0.0.0.0', port.prefix)!.mask : 'not set'}`]).concat(`   Default gateway  . : ${device.gateway || 'not set'}`, `   DNS server . . . . : ${device.dns || 'not set'}`) }
    case 'ping': {
      if (!argument) return needs('ping 192.168.1.11')
      const { ip, problem, trip: asked } = lookup(argument)
      if (!ip) return fail(problem!, asked)
      const trip = send(lan, deviceId, ip)
      const head = `Pinging ${argument === ip ? ip : `${argument} [${ip}]`} with 32 bytes of data:`
      if (!trip.ok) return { ok: false, trip, lines: [head, ...Array.from({ length: 4 }, () => trip.stage === 'reply' || trip.path.length > 1 ? 'Request timed out.' : 'Destination host unreachable.'), 'Packets: Sent = 4, Received = 0, Lost = 4 (100% loss)', `Why: ${trip.problem}`] }
      const routers = trip.path.slice(1, -1).filter(id => find(lan, id).kind === 'router').length
      const away = trip.path.length > 1
      return {
        ok: true, trip,
        event: !away ? undefined : crossesRouter(lan, trip.path) ? 'lan:routed' : 'lan:ping',
        lines: [head, ...Array.from({ length: 4 }, (_, i) => `Reply from ${ip}: bytes=32 time${away ? `=${1 + routers * 2 + (i % 2)}ms` : '<1ms'} TTL=${128 - routers}`), 'Packets: Sent = 4, Received = 4, Lost = 0 (0% loss)'],
      }
    }
    case 'tracert': case 'traceroute': {
      if (!argument) return needs('tracert 192.168.2.10')
      const { ip, problem, trip: asked } = lookup(argument)
      if (!ip) return fail(problem!, asked)
      const trip = send(lan, deviceId, ip)
      // Switches are invisible to tracert, exactly as in real life.
      const stops = trip.path.slice(1).filter(id => find(lan, id).kind !== 'switch')
      const lines = [`Tracing route to ${ip}`, ...stops.map((id, i) => `  ${i + 1}   ${1 + i} ms   ${i === stops.length - 1 && trip.ok ? ip : find(lan, id).name}`)]
      return trip.ok ? { ok: true, trip, lines: [...lines, 'Trace complete.'] } : { ok: false, trip, lines: [...lines, '  *   Request timed out.', `Why: ${trip.problem}`] }
    }
    case 'nslookup': {
      if (!argument) return needs('nslookup intranet.local')
      const { ip, problem, trip } = resolve(lan, device, argument)
      return ip ? { ok: true, trip, lines: [`Server:  ${device.dns}`, `Name:    ${cleanName(argument)}`, `Address: ${ip}`] } : fail(problem!, trip)
    }
    case 'curl': case 'browse': case 'open': {
      const host = argument.replace(/^https?:\/\//i, '').split(/[/:]/)[0]
      if (!host) return needs('curl http://intranet.local')
      const { ip, problem, trip: asked } = lookup(host)
      if (!ip) return fail(`Could not open ${host}. ${problem}`, asked)
      const trip = send(lan, deviceId, ip)
      if (!trip.ok) return fail(`Could not open ${host}. ${trip.problem}`, trip)
      const server = find(lan, trip.path[trip.path.length - 1])
      if (server.kind !== 'server' || !server.web) return fail(`${server.name} answered, but no web service is running on port 80. Connection refused.`, trip)
      return { ok: true, trip, event: ip !== host && trip.path.length > 1 ? 'lan:web' : undefined, page: host, lines: ['HTTP/1.1 200 OK', 'Content-Type: text/html', '', `<h1>Welcome to ${server.name}</h1>`] }
    }
    default: return fail(`'${command}' is not a command here. Type help to see what you can use.`)
  }
}
