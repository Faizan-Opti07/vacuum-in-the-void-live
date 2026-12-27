/* How Mano the kitten follows the pointer: he strolls, jumps when it is far, and sits down beside it. No drawing here, so it can be tested. */
import type { Spot } from './dragon'

export type KittenMood = 'walk' | 'ready' | 'leap' | 'fall' | 'land' | 'sit' | 'wash' | 'play' | 'nap' | 'purr' | 'love'

/** He sits beside the pointer and a little lower, so what is pointed at stays visible. */
const BESIDE = { x: 74, y: 42 }
/** The middle of him stays this far inside the window. */
const EDGE = { x: 34, y: 27 }
/** Closer than this and he hops aside. */
export const KITTEN_KEEP_AWAY = 56
const SLOWEST = 30
/** A stroll, in pixels per second. Longer ways he covers with jumps. */
export const STROLL = 125
/** He only gets up when his place is this far away, and not for every small movement. */
const GET_UP = 34
const LONGEST_JUMP = 270
const PAUSE = 0.5 // Seconds on his feet between two jumps.
const FASTEST_TURN = 6.5
const PURR_SECONDS = 2.2
/** Seconds between two big hearts, so they stay something special and do not get in the way of reading. */
export const LOVE_PAUSE = 12
/** What he does while the pointer rests, for about how many seconds. */
const rests: Array<[KittenMood, number]> = [['sit', 1.2], ['love', 3], ['sit', 2.5], ['play', 2], ['wash', 5], ['sit', 3], ['play', 2], ['nap', 12]]

const ease = (rate: number, seconds: number) => 1 - Math.exp(-rate * seconds)
const within = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

interface Jump { from: Spot; to: Spot; height: number; seconds: number; at: number }

export function createKittenWalk(start: Spot, random = Math.random) {
  const speed = { x: 0, y: 0 }
  let side = 1
  let rest = 0
  let left = 0
  let pause = PAUSE
  let turning = 0
  let jump: Jump | null = null
  let hopping = false // A jump on the spot, in play
  let sinceLove = LOVE_PAUSE

  const lift = (it: Jump, at: number) => 4 * it.height * at * (1 - at)
  const plan = (from: Spot, to: Spot): Jump => {
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    return { from: { x: from.x, y: from.y }, to, height: 24 + length * 0.13, seconds: 0.44 + length / 560, at: 0 }
  }
  /** Whether he would fly past the pointer without covering it. */
  const clear = (it: Jump, pointer: Spot) => Array.from({ length: 9 }, (_, i) => i / 8).every(at =>
    Math.hypot(it.from.x + (it.to.x - it.from.x) * at - pointer.x, it.from.y + (it.to.y - it.from.y) * at - lift(it, at) - pointer.y) > 52)

  return {
    x: start.x,
    y: start.y,
    /** How high he is above the ground. */
    lift: 0,
    /** Pixels per second on the ground. */
    speed: 0,
    /** Where he faces, seen from above: 0 is right, a quarter turn is towards you, a half turn is left. */
    heading: 0.35,
    /** On which side the pointer is: -1 is left. */
    pointerSide: -1,
    mood: 'walk' as KittenMood,

    step(seconds: number, pointer: Spot, width: number, height: number) {
      const dt = Math.min(seconds, 0.05)
      const away = { x: this.x - pointer.x, y: this.y - pointer.y }
      const gap = Math.hypot(away.x, away.y) || 1

      // His place is on the side where he already is, unless there is no room.
      if (Math.abs(away.x) > 24) side = Math.sign(away.x)
      if (pointer.x + side * BESIDE.x > width - EDGE.x) side = -1
      if (pointer.x + side * BESIDE.x < EDGE.x) side = 1
      this.pointerSide = -side
      const goal = { x: within(pointer.x + side * BESIDE.x, EDGE.x, width - EDGE.x), y: within(pointer.y + BESIDE.y, EDGE.y, height - EDGE.y) }
      const way = { x: goal.x - this.x, y: goal.y - this.y }
      const distance = Math.hypot(way.x, way.y) || 1
      const towards = Math.atan2(way.y + distance * 0.3, way.x) // Turned to you a little, so his face is seen.
      const resting = !['walk', 'ready', 'leap', 'fall', 'land'].includes(this.mood)

      const crouch = (next: Jump, wait: number, hop: boolean) => { jump = next; hopping = hop; left = wait; this.mood = 'ready' }
      const settle = () => {
        if (rests[rest][0] === 'love') { if (sinceLove < LOVE_PAUSE) rest += 1; else sinceLove = 0 }
        this.mood = rests[rest][0]; left = rests[rest][1] * (0.8 + random() * 0.5)
      }

      let want = { x: 0, y: 0 }
      let look = side > 0 ? Math.PI - 0.8 : 0.8
      left -= dt
      sinceLove += dt

      if ((resting || this.mood === 'walk') && gap < KITTEN_KEEP_AWAY - 12) crouch(plan(this, goal), 0.06, false)
      else if (resting && distance > GET_UP) { this.mood = 'walk'; pause = Math.min(pause, 0.25) }
      else if (this.mood === 'walk') {
        look = towards
        pause -= dt
        const length = Math.min(LONGEST_JUMP, distance)
        const next = plan(this, { x: this.x + (way.x / distance) * length, y: this.y + (way.y / distance) * length })
        if (distance < 6) { rest = 0; settle() }
        else if (pause <= 0 && distance > 90 && Math.abs(wrap(towards - this.heading)) < 0.5 && clear(next, pointer)) crouch(next, 0.24, false)
        else {
          // He goes round the pointer, not over it, and slows down while he turns.
          const pace = Math.min(STROLL, Math.max(SLOWEST, distance * 1.7)) * Math.max(0.15, Math.cos(wrap(towards - this.heading)))
          const shy = Math.max(0, 1 - (gap - KITTEN_KEEP_AWAY) / 50) * 1.3
          const heading = { x: way.x / distance + (away.x / gap) * shy, y: way.y / distance + (away.y / gap) * shy }
          const size = Math.max(1, Math.hypot(heading.x, heading.y))
          want = { x: (heading.x / size) * pace, y: (heading.y / size) * pace }
        }
      } else if (this.mood === 'ready') {
        if (!hopping) look = towards
        if (left <= 0 && jump) {
          jump.from = { x: this.x, y: this.y } // He slid on a little while he crouched.
          this.mood = 'leap'
        }
      } else if (this.mood === 'land') {
        if (!hopping) look = this.heading
        if (left <= 0) { if (hopping) { rest = (rest + 1) % rests.length; settle() } else { this.mood = 'walk'; pause = PAUSE } }
      } else if (resting && left <= 0) {
        if (this.mood === 'play') {
          const up = plan(this, { x: this.x, y: this.y })
          if (clear(up, pointer)) crouch(up, 0.28, true)
          else { rest = (rest + 1) % rests.length; settle() }
        } else { rest = this.mood === 'purr' ? 0 : (rest + 1) % rests.length; settle() }
      }

      if (jump && (this.mood === 'leap' || this.mood === 'fall')) {
        const { from, to } = jump
        jump.at = Math.min(1, jump.at + dt / jump.seconds)
        this.x = from.x + (to.x - from.x) * jump.at
        this.y = from.y + (to.y - from.y) * jump.at
        this.lift = lift(jump, jump.at)
        this.mood = jump.at < 0.5 ? 'leap' : 'fall'
        speed.x = speed.y = 0
        if (!hopping) look = Math.atan2(to.y - from.y + 0.3 * Math.hypot(to.x - from.x, to.y - from.y), to.x - from.x)
        if (jump.at === 1) { this.mood = 'land'; left = 0.2; this.lift = 0; jump = null }
      } else {
        const change = ease(9, dt)
        speed.x += (want.x - speed.x) * change
        speed.y += (want.y - speed.y) * change
        this.x = within(this.x + speed.x * dt, Math.min(this.x, EDGE.x), Math.max(this.x, width - EDGE.x))
        this.y = within(this.y + speed.y * dt, Math.min(this.y, EDGE.y), Math.max(this.y, height - EDGE.y))
      }
      this.speed = Math.hypot(speed.x, speed.y)

      // He turns with his whole body, a little at a time.
      turning += (within(wrap(look - this.heading) * 7, -FASTEST_TURN, FASTEST_TURN) - turning) * ease(14, dt)
      this.heading = wrap(this.heading + turning * dt)
    },

    /** A click makes him happy, unless he is on his way. */
    purr() {
      if (['walk', 'ready', 'leap', 'fall', 'land'].includes(this.mood)) return false
      this.mood = 'purr'
      left = PURR_SECONDS
      return true
    },
  }
}
