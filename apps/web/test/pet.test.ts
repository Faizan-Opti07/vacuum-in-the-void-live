import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDragon, KEEP_AWAY, type Spot } from '../src/shared/pet/dragon'
import { createKittenPose, JOINTS } from '../src/shared/pet/kittenPose'
import { createHearts, lookOf, MINI_HEARTS } from '../src/shared/pet/hearts'
import { createKittenWalk, KITTEN_KEEP_AWAY, LOVE_PAUSE, STROLL } from '../src/shared/pet/kittenWalk'

const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y)
const W = 1280
const H = 800

test('Hun-Tiandi keeps clear of the pointer, and leaves at once when it lands on him', () => {
  const dragon = createDragon({ x: -40, y: 400 })
  const nearest = (pointer: Spot) => Math.min(...dragon.body.map(spot => far(spot, pointer)))
  for (let i = 0; i < 1800; i++) { // Ordinary mouse movement
    const pointer = { x: 640 + Math.cos(i / 90) * 400, y: 400 + Math.sin(i / 60) * 250 }
    dragon.step(1 / 60, pointer, W, H)
    assert.ok(nearest(pointer) >= KEEP_AWAY - 24, `${nearest(pointer)} px away at step ${i}`)
  }
  for (let part = 0; part < dragon.body.length; part++) { // Pointer dropped right on him
    const pointer = { x: dragon.body[part].x, y: dragon.body[part].y }
    for (let i = 0; i < 15; i++) dragon.step(1 / 60, pointer, W, H)
    assert.ok(nearest(pointer) >= 50, `${nearest(pointer)} px away after a quarter second`)
    for (let i = 0; i < 60; i++) dragon.step(1 / 60, pointer, W, H)
  }
})

test('his head never jumps: position, direction and roll all change a little at a time', () => {
  const dragon = createDragon({ x: -40, y: 400 })
  const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
  let pointer = { x: 640, y: 400 }
  let turnBefore = 0
  let rolledOver = 0
  for (let i = 0; i < 9000; i++) {
    if (i % 90 === 0) pointer = { x: (i * 7919) % W, y: (i * 104729) % H } // Sudden jumps across the window
    const before = { x: dragon.body[0].x, y: dragon.body[0].y, roll: dragon.body[0].roll, heading: dragon.heading }
    dragon.step(1 / 60, pointer, W, H)
    const [head, neck] = dragon.body
    const turn = angle(dragon.heading, before.heading)
    assert.ok(far(head, before) < 34, `moved ${far(head, before)} px at ${i}`)
    assert.ok(turn < 0.12, `turned ${turn} at ${i}`)
    assert.ok(Math.abs(turn - turnBefore) < 0.04, `turn started suddenly at ${i}`)
    assert.ok(Math.abs(head.roll - before.roll) < 0.13, `rolled ${head.roll - before.roll} at ${i}`)
    assert.ok(Math.abs(head.roll - neck.roll) < 0.3, 'the neck keeps up')
    turnBefore = turn
    if ((before.roll < Math.PI / 2) !== (head.roll < Math.PI / 2)) rolledOver++
  }
  assert.ok(rolledOver > 5, 'the test did make him change direction')
})

test('Hun-Tiandi stays near, keeps moving and stays inside the window', () => {
  for (const pointer of [{ x: 640, y: 400 }, { x: 5, y: 5 }, { x: W - 5, y: H - 5 }, { x: W - 5, y: 5 }, { x: 5, y: H - 5 }]) {
    const dragon = createDragon({ x: 640, y: 400 })
    for (let i = 0; i < 500; i++) dragon.step(1 / 60, pointer, W, H)
    let path = 0
    for (let i = 0; i < 600; i++) {
      const before = { ...dragon.body[0] }
      dragon.step(1 / 60, pointer, W, H)
      const [head] = dragon.body
      path += far(before, head)
      assert.ok(far(head, pointer) < 360, 'near the pointer')
      assert.ok(head.x > 0 && head.x < W && head.y > 0 && head.y < H, `head at ${Math.round(head.x)}, ${Math.round(head.y)}`)
    }
    assert.ok(path > 300, 'still moving')
  }
})

test('dust falls down and never piles up', () => {
  const dragon = createDragon({ x: 200, y: 200 })
  for (let i = 0; i < 3000; i++) {
    if (i % 5 === 0) dragon.sparkle(dragon.body[0])
    dragon.step(1 / 60, { x: 600, y: 300 }, W, H)
  }
  assert.ok(dragon.motes.length > 0 && dragon.motes.length < 700)
  const old = dragon.motes.filter(mote => mote.age > 1.2)
  assert.ok(old.length > 0 && old.every(mote => mote.vy > 0))
})

test('he dances when the pointer rests, on the same gentle terms, and stops when it moves', () => {
  for (const pointer of [{ x: 640, y: 400 }, { x: 60, y: 700 }]) {
    const dragon = createDragon({ x: 400, y: 400 })
    const run = (seconds: number, at: (i: number) => Spot, each?: (before: Spot, heading: number) => void) => {
      for (let i = 0; i < seconds * 60; i++) { const before = { ...dragon.body[0] }; const { heading } = dragon; dragon.step(1 / 60, at(i), W, H); each?.(before, heading) }
    }
    run(1, () => pointer)
    assert.ok(dragon.dance < 0.05, 'not at once')
    run(3, i => ({ x: pointer.x + i % 3, y: pointer.y })) // A hand that shakes a little
    assert.ok(dragon.dance > 0.9, 'dancing')
    let path = 0
    run(12, () => pointer, (before, heading) => {
      const [head] = dragon.body
      path += far(before, head)
      assert.ok(far(before, head) < 14, `jumped ${far(before, head)} px`)
      assert.ok(Math.abs(Math.atan2(Math.sin(dragon.heading - heading), Math.cos(dragon.heading - heading))) < 0.12)
      assert.ok(head.x > 0 && head.x < W && head.y > 0 && head.y < H, `head at ${head.x}, ${head.y}`)
      assert.ok(Math.min(...dragon.body.map(spot => far(spot, pointer))) >= KEEP_AWAY - 24)
    })
    assert.ok(path > 2000, `only ${path} px in 12 seconds`)
    run(1, i => ({ x: pointer.x + i * 4, y: pointer.y }))
    assert.ok(dragon.dance < 0.05, 'calm again')
  }
})

test('he takes a rest between dances, and never dances while somebody types', () => {
  const dragon = createDragon({ x: 400, y: 400 })
  const pointer = { x: 640, y: 400 }
  const seen: boolean[] = []
  for (let i = 0; i < 60 * 50; i++) { dragon.step(1 / 60, pointer, W, H); seen.push(dragon.dance > 0.5) }
  const starts = seen.filter((now, i) => now && !seen[i - 1]).length
  assert.equal(starts, 3)
  dragon.settle()
  for (let i = 0; i < 600; i++) dragon.step(1 / 60, pointer, W, H)
  assert.ok(dragon.dance < 0.01)
  dragon.step(1 / 60, { x: 500, y: 300 }, W, H)
  for (let i = 0; i < 240; i++) dragon.step(1 / 60, { x: 500, y: 300 }, W, H)
  assert.ok(dragon.dance > 0.9, 'moving the pointer wakes him')
})

test('Mano sits down beside the pointer, never on it', () => {
  const kitten = createKittenWalk({ x: 300, y: 500 })
  const run = (seconds: number, at: (i: number) => Spot, each?: () => void) => {
    for (let i = 0; i < seconds * 60; i++) { kitten.step(1 / 60, at(i), W, H); each?.() }
  }
  for (const pointer of [{ x: 640, y: 400 }, { x: 5, y: 5 }, { x: W - 5, y: H - 5 }, { x: 5, y: H - 5 }, { x: W - 5, y: 5 }, { x: 640, y: H - 3 }]) {
    run(16, () => pointer)
    assert.ok(far(kitten, pointer) > KITTEN_KEEP_AWAY - 12 && far(kitten, pointer) < 130, `${far(kitten, pointer)} px away`)
    assert.ok(kitten.x > 30 && kitten.x < W - 30 && kitten.y > 20 && kitten.y < H - 20, `at ${kitten.x}, ${kitten.y}`)
    run(6, () => pointer, () => assert.notEqual(kitten.mood, 'walk', 'he stays'))
  }
  run(14, () => ({ x: 640, y: 400 }))
  const spot = { x: kitten.x, y: kitten.y }
  run(3, i => ({ x: 640 + i % 5, y: 400 }))
  assert.ok(far(spot, kitten) < 1, 'a small shake does not wake him')

  // The pointer lands on him: he hops aside.
  const at = { x: kitten.x, y: kitten.y }
  run(1, () => at)
  assert.ok(far(kitten, at) > 40, `still ${far(kitten, at)} px away`)
})

test('Mano strolls, jumps over longer ways, and turns a little at a time', () => {
  const kitten = createKittenWalk({ x: 300, y: 300 })
  let jumps = 0
  let highest = 0
  let turned = 0
  let longest = 0
  let from = { x: 0, y: 0 }
  for (let i = 0; i < 60 * 60; i++) {
    const before = { ...kitten }
    const wide = Math.floor(i / 600) % 2 ? 1100 : 180
    kitten.step(1 / 60, { x: wide, y: 400 + Math.sin(i / 200) * 250 }, W, H)
    const air = kitten.mood === 'leap' || kitten.mood === 'fall'
    if (air && before.mood === 'ready') { jumps++; from = before }
    if (air) longest = Math.max(longest, far(from, kitten))
    highest = Math.max(highest, kitten.lift)
    if (!air && kitten.mood !== 'land') assert.ok(far(before, kitten) * 60 <= STROLL + 1, `runs at ${far(before, kitten) * 60}`)
    assert.ok(far(before, kitten) < 5, `flew ${far(before, kitten)} px`)
    assert.ok(Math.abs(kitten.lift - before.lift) < 6, 'no sudden height')
    const turn = Math.atan2(Math.sin(kitten.heading - before.heading), Math.cos(kitten.heading - before.heading))
    assert.ok(Math.abs(turn) < 0.12, `turned ${turn}`)
    turned = Math.max(turned, Math.sin(kitten.heading))
  }
  assert.ok(jumps > 8, `${jumps} jumps`)
  assert.ok(longest > 240, `the longest jump is ${longest} px`)
  assert.ok(highest > 25 && highest < 60, `${highest} px high`)
  assert.ok(turned > 0.98, 'he shows his face while he turns round')
})

test('Mano hops in play, sleeps when nothing happens and likes a click', () => {
  const kitten = createKittenWalk({ x: 700, y: 440 })
  const seen = new Set<string>()
  const place = { x: 0, y: 0 }
  for (let i = 0; i < 60 * 45; i++) { kitten.step(1 / 60, { x: 640, y: 400 }, W, H); seen.add(kitten.mood); if (i === 200) { place.x = kitten.x; place.y = kitten.y } }
  for (const mood of ['sit', 'love', 'play', 'leap', 'wash', 'nap']) assert.ok(seen.has(mood), mood)
  assert.ok(far(place, kitten) < 2, 'he plays on the spot')
  while (kitten.mood !== 'sit') kitten.step(1 / 60, { x: 640, y: 400 }, W, H)
  assert.equal(kitten.purr(), true)
  assert.equal(kitten.mood, 'purr')
})

test('the joints of Mano stay joined in every pose', () => {
  const pose = createKittenPose()
  for (const mood of ['walk', 'ready', 'leap', 'fall', 'land', 'sit', 'play', 'wash', 'nap', 'purr', 'love'] as const) for (let i = 0; i < 90; i++) {
    const { joints } = pose(mood, 70, 0, 1 / 60)
    assert.equal(joints.length, JOINTS)
    assert.ok(joints.flat().every(value => Number.isFinite(value) && Math.abs(value) < 38), mood)
  }
})

test('a big heart rises, bursts, rains to the bottom of the window and leaves nothing behind', () => {
  for (const start of [{ x: 640, y: 600 }, { x: 20, y: 60 }, { x: W - 5, y: H - 20 }]) {
    const hearts = createHearts()
    hearts.big(start.x, start.y)
    let most = 0
    let highest = start.y
    const fell = new Set<object>()
    let seconds = 0
    for (; hearts.all.length && seconds < 20; seconds += 1 / 60) {
      hearts.step(1 / 60, W, H)
      most = Math.max(most, hearts.all.length)
      for (const heart of hearts.all) {
        assert.ok(heart.x >= 0 && heart.x <= W && heart.y <= H && Number.isFinite(heart.y), `at ${heart.x}, ${heart.y}`)
        const { scale, alpha } = lookOf(heart)
        assert.ok(scale > 0 && scale < 1.6 && alpha >= 0 && alpha <= 1)
        if (heart.kind === 'big') highest = Math.min(highest, heart.y)
        if (heart.lying >= 0) fell.add(heart)
      }
    }
    assert.ok(highest <= start.y && highest > 0, `bursts at ${highest}`)
    assert.equal(most, MINI_HEARTS)
    assert.equal(fell.size, MINI_HEARTS, 'every mini heart reaches the bottom')
    assert.ok(seconds < 12, `gone after ${seconds} s`)
  }
})

test('Mano throws a big heart soon after he stops, but not again and again', () => {
  const kitten = createKittenWalk({ x: 300, y: 500 })
  const thrown: number[] = []
  // The pointer moves every seven seconds, so he stops many times.
  for (let i = 0; i < 60 * 60; i++) {
    const before = kitten.mood
    kitten.step(1 / 60, { x: Math.floor(i / 420) % 2 ? 400 : 800, y: 400 }, W, H)
    if (kitten.mood === 'love' && before !== 'love') thrown.push(i / 60)
  }
  assert.ok(thrown.length >= 3, `${thrown.length} hearts`)
  thrown.slice(1).forEach((at, i) => assert.ok(at - thrown[i] >= LOVE_PAUSE - 0.1, `after ${at - thrown[i]} s`))
})
