import assert from 'node:assert/strict'
import { test } from 'node:test'
import { labTasks } from '@/features/labs/catalog/labTasks'
import { addressProblem, connect, createDevice, exampleLan, removeDevice, runCommand, send, startLan, type Device, type DeviceKind, type Lan } from '@/features/labs/scenarios/lan'

/** Works on a network by device name, the way a learner does. */
function bench(lan: Lan) {
  const id = (name: string) => lan.devices.find(device => device.name === name)!.id
  return {
    get lan() { return lan },
    add(kind: DeviceKind) { lan = { ...lan, devices: [...lan.devices, createDevice(kind, lan.devices, 0, 0)] } },
    cable(a: string, b: string) { const result = connect(lan, id(a), id(b)); lan = result.lan; return result.error },
    set(name: string, change: Partial<Device>, ...ips: string[]) {
      lan = { ...lan, devices: lan.devices.map(device => device.name === name ? { ...device, ...change, ports: device.ports.map((port, i) => ips[i] ? { ip: ips[i], prefix: 24 } : port) } : device) }
    },
    remove(name: string) { lan = removeDevice(lan, id(name)) },
    run: (name: string, line: string) => runCommand(lan, id(name), line),
  }
}

test('the LAN lab can be finished by following its hints', () => {
  const net = bench(startLan())
  const events: Array<string | undefined> = []
  net.cable('PC1', 'Switch1'); net.cable('PC2', 'Switch1')
  net.set('PC1', {}, '192.168.1.10'); net.set('PC2', {}, '192.168.1.11')
  events.push(net.run('PC1', 'ping 192.168.1.11').event)
  net.add('server'); net.cable('Server1', 'Switch1')
  net.set('Server1', { web: true, dnsOn: true, record: { name: 'intranet.local', ip: '192.168.1.20' } }, '192.168.1.20')
  net.set('PC1', { dns: '192.168.1.20' })
  events.push(net.run('PC1', 'curl http://intranet.local').event)
  net.add('router'); net.add('pc'); net.cable('Router1', 'Switch1'); net.cable('Router1', 'PC3')
  net.set('Router1', {}, '192.168.1.1', '192.168.2.1')
  net.set('PC1', { gateway: '192.168.1.1' }); net.set('PC3', { gateway: '192.168.2.1' }, '192.168.2.10')
  events.push(net.run('PC1', 'ping 192.168.2.10').event)
  assert.deepEqual(events, labTasks['lan-builder'].map(task => task.event))
})

test('a failed ping explains what is missing', () => {
  const net = bench(startLan())
  const why = (line = 'ping 192.168.1.11') => { const result = net.run('PC1', line); assert.equal(result.ok, false); assert.equal(result.event, undefined); return result.lines.at(-1)! }
  assert.match(why(), /PC1: no IP address yet/)
  net.set('PC1', {}, '192.168.1.10')
  assert.match(why(), /PC1 has no cable/)
  net.cable('PC1', 'Switch1'); net.cable('PC2', 'Switch1')
  assert.match(why(), /Nobody answered for 192\.168\.1\.11/)
  net.set('PC2', {}, '192.168.1.11')
  assert.equal(net.run('PC1', 'ping 192.168.1.11').ok, true)
  assert.match(why('ping 192.168.2.10'), /no default gateway/)
  net.add('laptop'); net.cable('Laptop1', 'Switch1'); net.set('Laptop1', {}, '192.168.1.11')
  assert.match(why(), /Two devices use 192\.168\.1\.11: PC2 and Laptop1/)
  assert.match(why('ping 300.1.1.1'), /not a valid IP/)
  assert.match(why('ping intranet.local'), /no DNS server/)
})

test('a reply needs a way back, and a switch does not join two networks', () => {
  const net = bench(exampleLan())
  assert.equal(net.run('PC1', 'ping 192.168.2.20').event, 'lan:routed')
  net.set('Laptop1', { gateway: '' })
  assert.match(net.run('PC1', 'ping 192.168.2.20').lines.at(-1)!, /reply got lost.*Laptop1 has no default gateway/)
  net.remove('Router1')
  net.cable('Switch1', 'Switch2')
  assert.equal(net.run('PC1', 'ping 192.168.2.20').ok, false)
  assert.equal(net.run('PC1', 'ping 192.168.1.11').ok, true)
})

test('names, web pages and routes behave like the real tools', () => {
  const net = bench(exampleLan())
  assert.deepEqual(net.run('PC1', 'nslookup INTRANET.local').lines.at(-1), 'Address: 192.168.2.10')
  assert.equal(net.run('PC1', 'curl http://intranet.local/').event, 'lan:web')
  assert.equal(net.run('PC1', 'curl http://192.168.2.10').event, undefined, 'the task asks for a name')
  assert.deepEqual(net.run('PC1', 'tracert 192.168.2.10').lines.slice(1, -1).map(line => line.trim().split(/\s+/).at(-1)), ['Router1', '192.168.2.10'])
  net.set('Server1', { web: false })
  assert.match(net.run('PC1', 'curl http://intranet.local').lines[0], /no web service/)
  assert.equal(net.run('Server1', 'curl http://intranet.local').event, undefined, 'a server opening itself proves nothing')
  assert.match(net.run('PC1', 'format c:').lines[0], /not a command/)
})

test('cables respect ports, and loops of switches do no harm', () => {
  const net = bench(startLan())
  assert.equal(net.cable('PC1', 'Switch1'), undefined)
  assert.match(net.cable('PC1', 'Switch1')!, /already connected/)
  assert.match(net.cable('PC1', 'PC2')!, /PC1 has no free port/)
  assert.match(net.cable('PC2', 'PC2')!, /different/)
  net.add('switch'); net.add('switch')
  net.cable('Switch1', 'Switch2'); net.cable('Switch2', 'Switch3'); net.cable('Switch3', 'Switch1'); net.cable('PC2', 'Switch3')
  net.set('PC1', {}, '192.168.1.10'); net.set('PC2', {}, '192.168.1.11')
  const trip = send(net.lan, net.lan.devices[1].id, '192.168.1.11')
  assert.equal(trip.ok, true)
  assert.equal(trip.path.length, 4, 'takes the short way round')
  assert.match(addressProblem('192.168.1.0', 24)!, /name of the network/)
  assert.match(addressProblem('192.168.1.255', 24)!, /broadcast/)
  assert.equal(addressProblem('192.168.1.255', 16), null)
})
