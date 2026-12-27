import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  addressName, ANYONE, example, freeSpot, isAddressRange, isIPv4, isOutside, nextName, onWay, outcomeText, placed, readyServices, travelled, weaknesses, WIDTH,
  type Connection, type Device,
} from '@/features/networks/network'
import { api } from '@/shared/api'

const device = (part: Partial<Device>): Device => ({ device_id: 'a', device_name: 'PC-1', device_type: 'PC', ip_address: '10.0.0.1', security_status: 'SECURE', pos_x: 0, pos_y: 0, ...part })

test('addresses are checked before the server is asked', () => {
  for (const text of ['10.0.0.5', '255.255.255.255']) assert.ok(isIPv4(text), text)
  for (const text of ['', '10.0.0', '10.0.0.256', '10.0.0.5/24', 'a.b.c.d']) assert.ok(!isIPv4(text), text)
  for (const text of ['10.0.0.0/24', '10.0.0.5', ANYONE]) assert.ok(isAddressRange(text), text)
  for (const text of ['10.0.0.0/33', '10.0.0.0/', '10.0.0.0/24/1', 'any']) assert.ok(!isAddressRange(text), text)
  for (const text of ['10.1.2.3', '192.168.0.1', '172.16.0.1', '172.31.0.1']) assert.ok(!isOutside(text), text)
  for (const text of ['203.0.113.10', '172.32.0.1', '100.1.1.1']) assert.ok(isOutside(text), text)
})

test('rules name the device behind an address', () => {
  const devices = [device({ device_name: 'Web', ip_address: '10.0.0.5' })]
  assert.equal(addressName('10.0.0.5/32', devices), 'Web')
  assert.equal(addressName('10.0.0.0/24', devices), '10.0.0.0/24')
  assert.equal(addressName(ANYONE, devices), 'anyone')
})

test('new devices get a free name and a free place', () => {
  assert.equal(nextName('PC', [device({}), device({ device_name: 'PC-3' })]), 'PC-2')
  const spots = Array.from({ length: 12 }).reduce<Array<{ x: number; y: number }>>(list => [...list, freeSpot('server', list)], [])
  assert.equal(new Set(spots.map(spot => `${spot.x} ${spot.y}`)).size, 12)
  // A network saved without places must not lie on one heap.
  const spread = placed([device({ device_id: 'a' }), device({ device_id: 'b' }), device({ device_id: 'c', pos_x: 400, pos_y: 90 }), device({ device_id: 'd', pos_x: 5000, pos_y: 90 })])
  assert.notDeepEqual([spread[0].pos_x, spread[0].pos_y], [spread[1].pos_x, spread[1].pos_y])
  assert.equal(spread[2].pos_x, 400)
  assert.ok(spread[3].pos_x < WIDTH, 'a device beyond the edge is moved inside')
})

test('the drawn way ends at the firewall that stopped the attack', () => {
  const attack = { path: ['pc', 'fw', 'web'].map(device_id => ({ device_id })), blocked_at: { device_id: 'fw' }, attacker: { device_id: 'pc', device_name: 'PC' } }
  assert.deepEqual(travelled(attack), ['pc', 'fw'])
  assert.deepEqual(travelled({ ...attack, blocked_at: null }), ['pc', 'fw', 'web'])
  assert.deepEqual(travelled({ ...attack, path: [], blocked_at: null }), ['pc'])
  const cable = (source_device_id: string, target_device_id: string): Connection => ({ connection_id: 'c', source_device_id, target_device_id, is_active: true })
  assert.ok(onWay(cable('fw', 'pc'), ['pc', 'fw']))
  assert.ok(!onWay(cable('fw', 'web'), ['pc', 'fw']))
  assert.ok(!onWay(cable('pc', 'web'), ['pc', 'fw', 'web']))
})

test('a missing cable is not called a good firewall', () => {
  assert.equal(outcomeText('EXPLOIT', 'BLOCKED', true).tone, 'good')
  assert.equal(outcomeText('EXPLOIT', 'BLOCKED', false).tone, 'warn')
})

test('the example uses only addresses that are safe to show, and leaves the protection to the learner', () => {
  for (const { ip_address: ip } of example.devices) assert.match(ip, /^(10\.|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.)/)
  assert.ok(!example.devices.some(item => (item.device_type as string) === 'FIREWALL'))
  assert.ok(example.services.filter(item => item.cve_id).length >= 2, 'a certificate needs two weak services')
})

test('answers without data are fine when something was deleted', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true, message: 'Rule deleted' }))
  await api('/rules/1', { method: 'DELETE' })
})

// The backend lies next to the website, in both repositories.
const catalogue = ['../../../backend/server', '../../server'].map(path => new URL(`${path}/engine/cveCatalog.js`, import.meta.url)).find(url => existsSync(url))
test('weak services are weak for the server too, and updates fix them', { skip: !catalogue && 'no backend here' }, () => {
  const { lookupCve, isAffected } = createRequire(import.meta.url)(fileURLToPath(catalogue!)) as { lookupCve: (id: string) => { requires: { authentication: string } } | null; isAffected: (entry: unknown, version: string) => boolean }
  for (const [cve, { fixed, needsLogin }] of Object.entries(weaknesses)) {
    const entry = lookupCve(cve)
    assert.ok(entry, cve)
    assert.ok(!isAffected(entry, fixed), `${cve} ${fixed}`)
    assert.equal(entry.requires.authentication === 'valid_credentials', Boolean(needsLogin), cve)
  }
  for (const { cve_id: cve, service_version: version, service_name: name } of readyServices) if (cve) assert.ok(isAffected(lookupCve(cve), version), name)
})
