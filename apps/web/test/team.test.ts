import assert from 'node:assert/strict'
import test from 'node:test'
import { changeDmz, readDmz, startDmz } from '@/features/labs/scenarios/dmz'
import { changeRecon, readRecon, startRecon } from '@/features/labs/scenarios/enumeration'
import { startLan, type Lan } from '@/features/labs/scenarios/lan'
import { changeLan, readLan } from '@/features/labs/scenarios/lanTable'
import { changeSubnets, readSubnets, startSubnets } from '@/features/labs/scenarios/subnet'
import { fingerprints, safetyCode } from '@/features/team/safetyCode'
import { TeamSession, type RoomView, type Step, type Wire } from '@/features/team/session'

type Listener = (data: never) => void
/** A tiny stand-in for the server: it numbers the steps and passes them on. */
class Hub {
  steps: Step[] = []
  run = 0
  wires = new Map<string, FakeWire>()
  view(): RoomView { return { room: 'r', lab: 'dmz-network', host: 'a', run: this.run, seq: this.steps.length, closes: 0, members: [{ id: 'a', name: 'Ann', online: true }, { id: 'b', name: 'Bo', online: true }], chat: [], steps: [...this.steps], invite: null } }
  tell(event: string, data: unknown) { for (const wire of this.wires.values()) if (wire.connected) wire.fire(event, data) }
}
class FakeWire implements Wire {
  connected = true
  active = true
  /** Answers that get lost: the server did the work, but this browser never hears of it. */
  losesAnswers = 0
  sent: string[] = []
  #listeners = new Map<string, Listener[]>()
  constructor(readonly hub: Hub, readonly user: string) { hub.wires.set(user, this) }
  on(event: string, listener: Listener) { this.#listeners.set(event, [...this.#listeners.get(event) ?? [], listener]) }
  fire(event: string, data?: unknown) { this.#listeners.get(event)?.forEach(listener => listener(data as never)) }
  connect() { this.connected = true; this.fire('connect') }
  disconnect() { this.connected = false }
  cut() { this.connected = false; this.fire('disconnect') }
  timeout() {
    return { emitWithAck: async (event: string, data: unknown) => {
      await new Promise(done => { setTimeout(done, Math.random() * 4) })
      if (!this.connected) throw new Error('timeout')
      const { id, run, ch, body, since = 0 } = data as Step & { run: number; since: number }
      if (event === 'room:resume') return { ok: true, data: { ...this.hub.view(), steps: this.hub.steps.filter(step => step.seq > since) } }
      if (event !== 'step') return { ok: true, data: {} }
      this.sent.push(id)
      if (run !== this.hub.run) return { ok: false, code: 'old', message: '' }
      if (!this.hub.steps.some(step => step.id === id)) {
        const step = { seq: this.hub.steps.length + 1, id, ch, by: this.user, body }
        this.hub.steps.push(step)
        this.hub.tell('step', step)
      }
      if (this.losesAnswers > 0) { this.losesAnswers -= 1; throw new Error('timeout') }
      return { ok: true, data: {} }
    } }
  }
}
const settle = async (...sessions: TeamSession[]) => { for (let i = 0; i < 400 && sessions.some(item => item.waiting.length); i += 1) await new Promise(done => { setTimeout(done, 10) }); await new Promise(done => { setTimeout(done, 10) }) }
const pair = () => { const hub = new Hub(); const wires = [new FakeWire(hub, 'a'), new FakeWire(hub, 'b')]; return { hub, wires, sessions: wires.map(wire => new TeamSession(wire, wire.user, hub.view())) } }
const table = (session: TeamSession) => session.steps.reduce<Lan>((lan, step) => { const action = readLan(step.body); return action ? changeLan(lan, action) : lan }, startLan())

test('two people who work at the same moment end with the same network', async () => {
  const { sessions: [ann, bo] } = pair()
  for (let i = 0; i < 6; i += 1) {
    ann.send('lan', { do: 'add', kind: 'pc', id: `a-${i}`, x: 100 + i, y: 100 })
    bo.send('lan', { do: 'add', kind: 'switch', id: `b-${i}`, x: 200 + i, y: 200 })
    bo.send('lan', { do: 'connect', from: `a-${i}`, to: `b-${i}` })
    ann.send('lan', { do: 'move', id: `b-${i}`, x: 300, y: 50 + i }, `move:b-${i}`)
  }
  await settle(ann, bo)
  assert.deepEqual(table(ann), table(bo))
  assert.ok(table(ann).devices.length > startLan().devices.length)
})

test('only the last place of a dragged device is sent', async () => {
  const { hub, sessions: [ann] } = pair()
  for (let x = 0; x < 50; x += 1) ann.send('lan', { do: 'move', id: 'pc-0', x, y: 5 }, 'move:pc-0')
  await settle(ann)
  assert.ok(hub.steps.length <= 3, `${hub.steps.length} steps`)
  assert.equal(hub.steps.at(-1)!.body.x, 49)
})

test('a lost answer never makes an action count twice', async () => {
  const { hub, wires: [wire], sessions: [ann, bo] } = pair()
  wire.losesAnswers = 1
  ann.send('dmz', { do: 'toggle', rule: 1 })
  ann.send('dmz', { do: 'toggle', rule: 2 })
  await settle(ann)
  assert.equal(hub.steps.length, 2)
  assert.deepEqual(ann.steps, bo.steps)
})

test('after a lost connection both catch up, in the same order', async () => {
  const { hub, wires: [wire], sessions: [ann, bo] } = pair()
  wire.cut()
  ann.send('shell', { line: 'pwd' })
  bo.send('shell', { line: 'ls' })
  await settle(bo)
  assert.equal(ann.steps.length, 0)
  wire.connect()
  await settle(ann, bo)
  assert.deepEqual(hub.steps.map(step => step.body.line), ['ls', 'pwd'])
  assert.deepEqual(ann.steps, bo.steps)
})

test('starting the lab again empties it for both, also what was still waiting', async () => {
  const { hub, sessions: [ann, bo] } = pair()
  ann.send('shell', { line: 'pwd' })
  await settle(ann)
  bo.send('shell', { line: 'too late' })
  hub.run = 1; hub.steps = []
  hub.tell('restarted', { run: 1, by: 'a' })
  await settle(ann, bo)
  assert.equal(ann.steps.length + bo.steps.length + hub.steps.length, 0)
  bo.send('shell', { line: 'ls' })
  await settle(bo)
  assert.equal(ann.steps.length, 1)
})

test('wrong actions from another browser are refused and never break a lab', () => {
  const odd: Array<Record<string, unknown>> = [{}, { do: 'move' }, { do: 'add', kind: '__proto__', id: 'x', x: 1, y: 1 }, { do: 'add', kind: 'pc', id: '<b>', x: 1, y: 1 }, { do: 'move', id: 'pc-0', x: NaN, y: 1 }, { do: 'move', id: 'pc-0', x: 1e9, y: 1 }, { do: 'text', id: 'pc-0', field: 'constructor', value: 'x' }, { do: 'text', id: 'pc-0', field: 'name', value: 'x'.repeat(5000) }, { do: 'scan', ip: '8.8.8.8' }, { do: 'finding', ip: '10.10.24.10', port: 'x' }, { do: 'check', id: 'toString', answer: 'x' }, { do: 'cidr', cidr: 99 }, { do: 'zone', zone: 'moon' }, { do: 'toggle', rule: '1' }, { do: 'port', id: 'pc-0', port: 0, prefix: 77 }, { do: 'load', what: 'x' }]
  for (const body of odd) {
    for (const read of [readLan, readDmz, readRecon, readSubnets]) assert.equal(read(body), null, JSON.stringify(body))
  }
  // Well formed, but about things that are not there
  assert.deepEqual(changeLan(startLan(), { do: 'connect', from: 'ghost', to: 'ghost' }), startLan())
  assert.deepEqual(changeLan(startLan(), { do: 'remove', id: 'ghost' }).devices, startLan().devices)
  assert.deepEqual(changeDmz(startDmz(), { do: 'move', rule: 999, by: 1 }), startDmz())
})

test('the fresh and the example table are the same in every browser', async () => {
  const first = changeLan(startLan(), { do: 'load', what: 'example' })
  await new Promise(done => { setTimeout(done, 5) })
  assert.deepEqual(changeLan(startLan(), { do: 'load', what: 'example' }), first)
  assert.equal(new Set(first.devices.map(item => item.id)).size, first.devices.length)
})

test('the shared benches give the right results', () => {
  const recon = changeRecon(startRecon(), { do: 'discover', target: '8.8.8.0/24' })
  assert.equal(recon.discovered.length, 0)
  assert.match(recon.log[0], /out of scope/)
  assert.ok(changeRecon(recon, { do: 'discover', target: '10.10.24.0/24' }).discovered.length > 1)
  assert.equal(changeSubnets(startSubnets(), { do: 'check', id: 'q1', answer: ' 192.168.10.64 ' }).checked.q1.right, true)
  assert.equal(changeSubnets(startSubnets(), { do: 'check', id: 'q1', answer: '192.168.10.0' }).checked.q1.right, false)
  assert.equal(changeDmz(startDmz(), { do: 'simulate' }).results?.every(item => item.pass), false)
})

const sdp = (digit: string, times = 1) => `v=0\r\n${`a=fingerprint:sha-256 ${Array(32).fill(digit.repeat(2)).join(':')}\r\n`.repeat(times)}m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n`

test('both sides of a call see the same safety code, and a changed certificate changes it', async () => {
  const code = await safetyCode(sdp('A'), sdp('B'))
  assert.match(code, /^(\d{5} ){5}\d{5}$/)
  assert.equal(await safetyCode(sdp('B'), sdp('A')), code)
  assert.equal(await safetyCode(sdp('a', 2), sdp('b')), code)
  assert.notEqual(await safetyCode(sdp('A'), sdp('C')), code)
  assert.equal(fingerprints(sdp('A', 3)).length, 1)
  await assert.rejects(safetyCode(sdp('A') + sdp('C'), sdp('B')))
  await assert.rejects(safetyCode('v=0', sdp('B')))
})
