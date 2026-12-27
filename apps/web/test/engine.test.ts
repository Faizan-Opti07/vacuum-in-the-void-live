import assert from 'node:assert/strict'
import test from 'node:test'
import { disguise, explain, journeyOf, median, planFor, type Trip } from '@/features/engine/trip'

const made = (part: Partial<Trip>): Trip => ({ id: 1, name: 'sam', status: 200, copy: 3001, totalUs: 900, ms: 3, taken: false, steps: [], ...part }) as Trip
const limiter = { part: 'limiter', us: 200, ok: true, limit: 30, left: 29, reset_ms: 9000, shared: true }
const token = { part: 'token', us: 80, ok: true }

test('a request that is refused goes no further, and every request comes back', () => {
  for (const narrow of [false, true]) {
    const plan = planFor([3001, 3002, 3003], narrow)
    const refused = journeyOf(made({ status: 401, steps: [limiter, { part: 'token', us: 90, ok: false }] as Trip['steps'] }), plan)!
    const stopped = journeyOf(made({ status: 429, steps: [{ ...limiter, ok: false, left: 0 }] as Trip['steps'] }), plan)!
    const whole = journeyOf(made({ steps: [limiter, token, { part: 'bloom', us: 60, ok: true, maybe: true, positions: [1], bits: [1] }, { part: 'cache', us: 90, ok: true, hit: false, shared: true }, { part: 'database', us: 400, ok: true }] as unknown as Trip['steps'] }), plan)!
    assert.deepEqual([stopped.marks.length, refused.marks.length, whole.marks.length], [1, 2, 5])
    assert.deepEqual([stopped.marks.at(-1)!.ok, refused.marks.at(-1)!.ok], [false, false])
    for (const { frames, end } of [refused, stopped, whole]) {
      const { x, y } = frames[frames.length - 1]
      assert.deepEqual({ x, y }, { x: plan.you.x, y: plan.you.y })
      assert.ok(frames.every(({ t }, i) => t <= end && (i === 0 || t >= frames[i - 1].t)))
    }
    assert.ok(plan.lanes.every(({ box }) => box.x >= 0 && box.x + box.w <= plan.width && box.y >= 0 && box.y + box.h <= plan.height), 'everything fits into the drawing')
  }
})

test('a request without an answer is not drawn, and a changed token is really changed', () => {
  assert.equal(journeyOf(made({ copy: null, status: 0 }), planFor([3001], false)), null)
  const text = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '')
  const issued = `${text({ alg: 'HS256', typ: 'JWT' })}.${text({ role: 'student' })}.signature`
  const read = (jwt: string, part: number) => JSON.parse(atob(jwt.split('.')[part].replaceAll('-', '+').replaceAll('_', '/'))) as Record<string, string>
  assert.equal(disguise(issued, 'valid'), issued)
  assert.equal(read(disguise(issued, 'admin'), 1).role, 'admin')
  assert.deepEqual([read(disguise(issued, 'unsigned'), 0).alg, disguise(issued, 'unsigned').split('.')[2]], ['none', ''])
  assert.match(explain(made({ status: 429, steps: [{ ...limiter, ok: false, left: 0 }] as Trip['steps'] })), /429|too many/i)
  assert.equal(median([5, 1, 9]), 5)
})
