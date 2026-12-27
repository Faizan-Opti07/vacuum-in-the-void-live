import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { joinStars, placeStars } from '../src/features/experts/constellation'
import { canEnter, initials, skills, when, type Expert, type LiveSession } from '../src/features/experts/experts'
import { pictureRate } from '../src/features/experts/stage'
import { backendFile } from './backendFile'

const expert = (id: string, ...fields: string[]) => ({ id, skills: fields }) as unknown as Expert

test('the website and the server know the same fields', () => {
  const source = readFileSync(backendFile('validators/expertSchemas.js'), 'utf8')
  const onServer = [...source.match(/const SKILLS = \[(.+)\]/)![1].matchAll(/'([^']+)'/g)].map(match => match[1])
  assert.deepEqual(Object.keys(skills).sort(), onServer.sort())
})

test('stars stay inside the sky, apart from each other, and keep their place', () => {
  const all = Array.from({ length: 14 }, (_, i) => expert(String(i), 'soc'))
  const stars = placeStars(all)
  for (const { x, y } of stars) assert.ok(x > 5 && x < 95 && y > 10 && y < 85, `${x} ${y}`)
  // 640 x 300 pixels is the sky on a desktop, and a star is 42 wide
  for (const [i, a] of stars.entries()) for (const b of stars.slice(i + 1)) assert.ok(Math.hypot((a.x - b.x) * 6.4, (a.y - b.y) * 3) > 44, `${a.expert.id} and ${b.expert.id}`)
  assert.deepEqual(placeStars(all.slice(0, 5)), stars.slice(0, 5))
})

test('only experts with a common field are joined', () => {
  const lines = joinStars(placeStars([expert('a', 'soc'), expert('b', 'cryptography'), expert('c', 'soc', 'governance')]))
  assert.deepEqual(lines.map(pair => pair.map(star => star.expert.id)), [['a', 'c']])
})

test('the door opens 15 minutes before the start, and always when live', () => {
  const now = Date.now()
  const at = (minutes: number, status = 'planned') => ({ status, starts_at: new Date(now + minutes * 60000).toISOString() }) as LiveSession
  assert.deepEqual([at(16), at(14), at(60, 'live')].map(item => canEnter(item, now)), [false, true, true])
  assert.match(when(new Date(2027, 0, 2, 9).toISOString(), new Date(2027, 0, 1, 23)), /^Tomorrow/)
  assert.equal(initials('  ada  maria lovelace'), 'AM')
})

test('more learners mean a smaller picture, never none and never too much', () => {
  assert.equal(pictureRate(0), 900_000)
  assert.ok(pictureRate(12) < pictureRate(6))
  assert.ok(pictureRate(12) * 12 <= 4_000_001 && pictureRate(1000) >= 150_000)
})
