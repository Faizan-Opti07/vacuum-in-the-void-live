import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'

// A throwaway data file, so tests never touch real accounts.
const folder = mkdtempSync(join(tmpdir(), 'vitv-test-'))
process.env.AUTH_DATA_FILE = join(folder, 'auth.json')
process.env.NODE_ENV = 'test'

let server: Server
let base = ''
before(async () => {
  const { createApp } = await import('../src/app.js')
  await new Promise<void>(resolve => { server = createApp().listen(0, '127.0.0.1', resolve) })
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
after(() => { server.close(); rmSync(folder, { recursive: true, force: true }) })

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function call(method: string, path: string, body?: unknown, token?: string): Promise<{ status: number; body: any }> {
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: response.status, body: await response.json() }
}
const progress = (labs: object, activity = {}) => ({ labs, lessons: {}, cases: {}, activity })
const lab = (completed: number[], updatedAt: number, earned = completed.length === 5) => ({ completed, answered: earned, earned, updatedAt })

let token = ''
let recovery = ''

test('register returns a session and a recovery code, and stores neither in plain text', async () => {
  const result = await call('POST', '/auth/register', { username: 'learner', email: 'Learner@Example.com', password: 'first-password' })
  assert.equal(result.status, 201)
  assert.equal(result.body.data.user.email, 'learner@example.com')
  assert.equal(result.body.data.user.password_hash, undefined)
  assert.equal(result.body.data.user.recovery_hash, undefined)
  token = result.body.data.token
  recovery = result.body.data.recovery_code
  assert.match(recovery, /^([A-Z2-9]{5}-){3}[A-Z2-9]{5}$/)
  const file = readFileSync(process.env.AUTH_DATA_FILE!, 'utf8')
  for (const secret of ['first-password', token, recovery, recovery.replaceAll('-', '')]) assert.ok(!file.includes(secret))
})

test('progress from two devices is combined and the newest version of a room wins', async () => {
  await call('PUT', '/progress', progress({ 'linux-fundamentals': lab([0, 1, 2, 3, 4], 200) }, { '2026-12-01': 5 }), token)
  const second = await call('PUT', '/progress', progress({ 'linux-fundamentals': lab([0], 100), 'build-a-dmz': lab([0, 1], 150) }, { '2026-12-01': 2, '2026-12-02': 1 }), token)
  assert.equal(second.status, 200)
  assert.deepEqual(second.body.data.labs['linux-fundamentals'].completed, [0, 1, 2, 3, 4])
  assert.deepEqual(second.body.data.labs['build-a-dmz'].completed, [0, 1])
  assert.deepEqual(second.body.data.activity, { '2026-12-01': 5, '2026-12-02': 1 })
  assert.equal((await call('GET', '/auth/me', undefined, token)).body.data.lifetime_xp, 300)
})

test('progress rejects unknown rooms and visitors who are not signed in', async () => {
  assert.equal((await call('PUT', '/progress', progress({ 'made-up-room': lab([0], 1) }), token)).status, 400)
  assert.equal((await call('PUT', '/progress', progress({ constructor: lab([0], 1) }), token)).status, 400)
  assert.equal((await call('PUT', '/progress', progress({}))).status, 401)
})

test('the leaderboard only shows people who opted in, and never their email', async () => {
  assert.deepEqual((await call('GET', '/leaderboard')).body.data, [])
  await call('PATCH', '/auth/me', { show_on_leaderboard: true }, token)
  assert.deepEqual((await call('GET', '/leaderboard')).body.data, [{ username: 'learner', xp: 300, country: null, region: null, rooms: 1 }])
})

test('learners choose a country and region, and can be ranked by them', async () => {
  assert.equal((await call('PATCH', '/auth/me', { country: 'XX' }, token)).status, 400)
  assert.equal((await call('PATCH', '/auth/me', { country: 'DE', region: 'PK-PB' }, token)).status, 400)
  const chosen = await call('PATCH', '/auth/me', { country: 'PK', region: 'PK-PB' }, token)
  assert.deepEqual([chosen.body.data.country, chosen.body.data.region, chosen.body.data.show_on_leaderboard], ['PK', 'PK-PB', true])

  const names = async (query: string) => (await call('GET', `/leaderboard${query}`)).body.data.map((row: { username: string }) => row.username)
  assert.deepEqual(await names('?country=PK'), ['learner'])
  assert.deepEqual(await names('?country=PK&region=PK-PB'), ['learner'])
  assert.deepEqual(await names('?country=PK&region=PK-SD'), [])
  assert.deepEqual(await names('?country=DE'), [])
  assert.deepEqual((await call('GET', '/leaderboard/areas')).body.data, [{ code: 'PK', learners: 1, xp: 300 }])
  assert.deepEqual((await call('GET', '/leaderboard/areas?country=PK')).body.data, [{ code: 'PK-PB', learners: 1, xp: 300 }])

  // Hidden learners are not counted anywhere, and moving away drops the region.
  await call('PATCH', '/auth/me', { show_on_leaderboard: false }, token)
  assert.deepEqual((await call('GET', '/leaderboard/areas')).body.data, [])
  assert.equal((await call('PATCH', '/auth/me', { country: 'DE' }, token)).body.data.region, null)
  await call('PATCH', '/auth/me', { country: null, show_on_leaderboard: true }, token)
})

test('a recovery code works once, sets a new password and signs out old sessions', async () => {
  assert.equal((await call('POST', '/auth/recover', { email: 'learner@example.com', recovery_code: 'AAAAA-AAAAA-AAAAA-AAAAA', password: 'second-password' })).status, 401)
  const good = await call('POST', '/auth/recover', { email: 'learner@example.com', recovery_code: recovery.toLowerCase().replaceAll('-', ' '), password: 'second-password' })
  assert.equal(good.status, 200)
  assert.notEqual(good.body.data.recovery_code, recovery)
  assert.equal((await call('GET', '/auth/me', undefined, token)).status, 401)
  assert.equal((await call('POST', '/auth/recover', { email: 'learner@example.com', recovery_code: recovery, password: 'third-password' })).status, 401)
  token = good.body.data.token
})

test('changing the password needs the current one; logout ends the session', async () => {
  assert.equal((await call('POST', '/auth/password', { current_password: 'wrong', password: 'fourth-password' }, token)).status, 400)
  const changed = await call('POST', '/auth/password', { current_password: 'second-password', password: 'fourth-password' }, token)
  assert.equal(changed.status, 200)
  await call('POST', '/auth/logout', {}, changed.body.data.token)
  assert.equal((await call('GET', '/auth/me', undefined, changed.body.data.token)).status, 401)
})

test('deleting an account removes everything about it', async () => {
  // Earlier tests used up this minute's sign-in attempts only partly; one more login fits.
  const login = await call('POST', '/auth/login', { email: 'learner@example.com', password: 'fourth-password' })
  assert.equal(login.status, 200)
  assert.equal((await call('DELETE', '/auth/me', { password: 'nope' }, login.body.data.token)).status, 400)
  assert.equal((await call('DELETE', '/auth/me', { password: 'fourth-password' }, login.body.data.token)).status, 200)
  assert.deepEqual(JSON.parse(readFileSync(process.env.AUTH_DATA_FILE!, 'utf8')), { users: [], sessions: [], progress: {} })
})
