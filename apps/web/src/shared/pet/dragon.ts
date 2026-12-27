/** How Hun-Tiandi moves. No drawing here, so the rules below can be tested. */

export interface Spot { x: number; y: number }
export interface Mote { x: number; y: number; vx: number; vy: number; size: number; age: number; life: number; tone: number; turn: number }
/** `roll` is how far this part has turned around its own length, in radians. */
export interface BodySpot extends Spot { roll: number }
export interface Dragon {
  /** Head first, tail last. */
  body: BodySpot[]
  motes: Mote[]
  /** Which way the head points, in radians. He always flies the way he looks. */
  heading: number
  speed: number
  /** Where the wings and legs are in their beat, in radians. */
  beat: number
  /** Eyes flare up after a click, then calm down. */
  glow: number
  time: number
  /** How much he dances: 0 is calm, 1 is a full dance. */
  dance: number
  /** Where the pointer was last seen. */
  pointer: Spot | null
  step(seconds: number, pointer: Spot, width: number, height: number): void
  sparkle(at: Spot): void
  /** Stay calm until the pointer moves again, because the visitor is typing. */
  settle(): void
}

export const BODY_POINTS = 37
const GAP = 5.2
/** No part of him rests closer to the pointer than this, so he never hides what you point at. */
export const KEEP_AWAY = 84
/** He circles a spot this far from the pointer. */
const DISTANCE = 172
const LOOP = { x: 80, y: 30 }
const SLOWEST = 48
const FASTEST = 760
const MOST_MOTES = 80
/** Resting roll: his back is up and leans a little towards us, whichever way he faces. */
const FACING_RIGHT = 0.42
const FACING_LEFT = Math.PI - 0.42

/**
 * The dance starts when the pointer rests, and uses three figures of the Chinese dragon dance:
 * weaving through the clouds, circling the pearl (the pointer) and riding the waves. Then he rests for a while.
 */
const DANCE_AFTER = 1.5
const FIGURE_SECONDS = 4.5
const FIGURES = ['clouds', 'pearl', 'waves', 'pearl'] as const
const DANCE_SECONDS = FIGURE_SECONDS * FIGURES.length
const REST_SECONDS = 6
const PEARL_RADIUS = 138
const DANCE_LOOP = { x: 100, y: 64 }
const DANCE_SPEED = 360
const FARTHEST = 262
const WALL = 85
/** A hand on the mouse is never quite still. */
const SHAKE = 6

/** Share of the way to go in `dt` seconds. Gives the same movement at any frame rate. */
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

/** `facing` is 1 to start off flying right, -1 to fly left. */
export function createDragon(start: Spot, facing: 1 | -1 = 1, random: () => number = Math.random): Dragon {
  let side = { x: 0.8, y: 0.6 }
  let turning = 0
  let rolling = 0
  let restingRoll = facing > 0 ? FACING_RIGHT : FACING_LEFT
  let owed = 0
  let idle = 0
  let restedAt: Spot | null = null

  const mote = (at: Spot, push: number): Mote => ({
    x: at.x + (random() - 0.5) * 10, y: at.y + (random() - 0.5) * 10,
    vx: (random() - 0.5) * push, vy: (random() - 0.4) * push * 0.6,
    size: 0.8 + random() * 1.7, age: 0, life: 1.1 + random() * 1.3, tone: Math.floor(random() * 3), turn: random() * 6.3,
  })

  /** Slides a spot out of the pointer's circle. Quick, but never in one jump. */
  function slideAway(spot: Spot, pointer: Spot, distance: number, dt: number) {
    const dx = spot.x - pointer.x
    const dy = spot.y - pointer.y
    const away = Math.hypot(dx, dy)
    if (away >= distance) return
    // Exactly on the pointer: leave towards the side he is resting on.
    const push = (distance - away) * ease(16, dt)
    spot.x += (away > 0.01 ? dx / away : side.x) * push
    spot.y += (away > 0.01 ? dy / away : side.y) * push
  }

  /** The spot he dances towards, always a little ahead of him. */
  function danceGoal(clock: number, head: Spot, pointer: Spot, width: number, height: number): Spot {
    const turn = Math.floor(clock / FIGURE_SECONDS)
    let figure = FIGURES[turn % FIGURES.length]
    const space = PEARL_RADIUS + 34
    if (figure === 'pearl' && (pointer.x < space || pointer.x > width - space || pointer.y < space || pointer.y > height - space)) figure = 'clouds'
    let goal: Spot
    if (figure === 'pearl') {
      // Each time the other way round. Seen from where he is now, so he can join the circle anywhere.
      const ahead = Math.atan2(head.y - pointer.y, head.x - pointer.x) + (turn % 4 === 1 ? 0.8 : -0.8)
      const radius = PEARL_RADIUS + Math.sin(clock * 7) * 16
      goal = { x: pointer.x + Math.cos(ahead) * radius, y: pointer.y + Math.sin(ahead) * radius }
    } else {
      const wave = figure === 'waves'
      // The middle of the figure, far enough inside the window for the whole swing.
      const middle = (at: number, swing: number, end: number) => Math.max(Math.min(swing, end / 2), Math.min(end - Math.min(swing, end / 2), at))
      const x = middle(pointer.x + side.x * (DISTANCE + 12), DANCE_LOOP.x + 85, width)
      const y = middle(pointer.y + side.y * (DISTANCE + 12), DANCE_LOOP.y + 85, height)
      goal = {
        x: x + Math.sin(clock * (wave ? 1.5 : 2.3)) * DANCE_LOOP.x,
        y: y + Math.sin(clock * (wave ? 5.4 : 4.6)) * DANCE_LOOP.y * (wave ? 0.8 : 1),
      }
    }
    // Never far off, or he would look like he left.
    const reach = Math.hypot(goal.x - pointer.x, goal.y - pointer.y)
    if (reach > FARTHEST) goal = { x: pointer.x + (goal.x - pointer.x) * FARTHEST / reach, y: pointer.y + (goal.y - pointer.y) * FARTHEST / reach }
    return { x: Math.min(width - 34, Math.max(34, goal.x)), y: Math.min(height - 34, Math.max(34, goal.y)) }
  }

  return {
    body: Array.from({ length: BODY_POINTS }, (_, i) => ({ x: start.x - i * GAP * facing, y: start.y, roll: restingRoll })),
    motes: [],
    heading: facing > 0 ? 0 : Math.PI,
    speed: SLOWEST,
    beat: 0,
    glow: 0,
    time: 0,
    dance: 0,
    pointer: null,

    step(seconds, pointer, width, height) {
      const dt = Math.min(seconds, 0.05)
      this.time += dt
      this.glow = Math.max(0, this.glow - dt * 1.6)

      if (!restedAt || Math.hypot(pointer.x - restedAt.x, pointer.y - restedAt.y) > SHAKE) { restedAt = { ...pointer }; idle = 0 } else idle += dt
      const clock = (idle - DANCE_AFTER) % (DANCE_SECONDS + REST_SECONDS)
      const dancing = idle >= DANCE_AFTER && clock < DANCE_SECONDS
      this.dance += ((dancing ? 1 : 0) - this.dance) * ease(dancing ? 2.4 : 5, dt)
      this.beat += dt * (2.6 + this.speed * 0.008 + this.dance * 4)
      // His eyes and dust pulse with the rhythm.
      this.glow = Math.max(this.glow, this.dance * (0.3 + 0.3 * Math.sin(this.time * 6.3)))

      // He trails behind the pointer, and changes side where the window ends.
      if (this.pointer) {
        const mx = pointer.x - this.pointer.x
        const my = pointer.y - this.pointer.y
        const moved = Math.hypot(mx, my)
        if (moved > 1) {
          const share = Math.min(1, moved / 220)
          side.x += (-mx / moved - side.x) * share
          side.y += (-my / moved - side.y) * share
        }
      }
      this.pointer = { ...pointer }
      const room = { x: DISTANCE + LOOP.x, y: DISTANCE + LOOP.y }
      if (pointer.x + side.x * room.x > width) side.x = -Math.abs(side.x)
      else if (pointer.x + side.x * room.x < 0) side.x = Math.abs(side.x)
      if (pointer.y + side.y * room.y > height) side.y = -Math.abs(side.y)
      else if (pointer.y + side.y * room.y < 0) side.y = Math.abs(side.y)
      const length = Math.hypot(side.x, side.y)
      side = length > 0.05 ? { x: side.x / length, y: side.y / length } : { x: 0.8, y: 0.6 }

      // A lazy figure of eight, so he is never quite still.
      const [head] = this.body
      const goal = {
        x: pointer.x + side.x * DISTANCE + Math.cos(this.time * 0.95) * LOOP.x,
        y: pointer.y + side.y * DISTANCE + Math.sin(this.time * 1.9) * LOOP.y,
      }
      if (dancing) {
        const next = danceGoal(clock, head, pointer, width, height)
        goal.x += (next.x - goal.x) * this.dance
        goal.y += (next.y - goal.y) * this.dance
      }
      const toGoal = { x: goal.x - head.x, y: goal.y - head.y }
      const distance = Math.hypot(toGoal.x, toGoal.y) || 1
      // Look where he wants to go, but bend around the pointer instead of flying through it.
      const fromPointer = { x: head.x - pointer.x, y: head.y - pointer.y }
      const gap = Math.hypot(fromPointer.x, fromPointer.y) || 1
      let shy = Math.max(0, 1 - (gap - KEEP_AWAY) / 60) * 1.4
      if (dancing) shy -= Math.max(0, (gap - FARTHEST + 22) / 40) * 1.4 * this.dance // Wide swings must not carry him off.
      // The faster he is, the earlier he turns back from the end of the window.
      const haste = Math.min(1, this.speed / 250)
      const inwards = (at: number, end: number) => (Math.max(0, WALL - at) - Math.max(0, at - end + WALL)) / WALL * 2.6 * haste
      const wall = { x: inwards(head.x, width), y: inwards(head.y, height) }
      const wanted = Math.atan2(toGoal.y / distance + (fromPointer.y / gap) * shy + wall.y, toGoal.x / distance + (fromPointer.x / gap) * shy + wall.x)

      // Steer like something with weight: speed, turning and rolling all build up and fade out.
      const pace = Math.min(FASTEST, Math.max(SLOWEST, distance * 2.7))
      const dancePace = Math.min(DANCE_SPEED, Math.max(150, distance * 3.6))
      this.speed += (pace + (dancePace - pace) * (dancing ? this.dance : 0) - this.speed) * ease(4, dt)
      const sharpest = Math.min(6.5, 1.2 + this.speed / 45)
      const steer = distance > 12 ? Math.max(-sharpest, Math.min(sharpest, wrap(wanted - this.heading) * 4.5)) : 0
      turning += (steer - turning) * ease(9, dt)
      this.heading = wrap(this.heading + turning * dt)
      head.x += Math.cos(this.heading) * this.speed * dt
      head.y += Math.sin(this.heading) * this.speed * dt
      slideAway(head, pointer, KEEP_AWAY + 14, dt) // The head is bigger than the rest.

      // Going the other way, he rolls over his back. The gap between the limits stops him dithering.
      const across = Math.cos(this.heading)
      if (across > 0.3) restingRoll = FACING_RIGHT
      else if (across < -0.3) restingRoll = FACING_LEFT
      const sway = Math.sin(this.time * 6.3) * 0.4 * this.dance
      rolling += ((restingRoll + sway - head.roll) * 26 - rolling * 9.5) * dt
      head.roll += rolling * dt

      // Every point is pulled along by the one before it, and rolls just after it.
      for (let i = 1; i < this.body.length; i++) {
        const before = this.body[i - 1]
        const spot = this.body[i]
        const dx = spot.x - before.x
        const dy = spot.y - before.y
        const apart = Math.hypot(dx, dy) || 1
        spot.x = before.x + (dx / apart) * GAP
        spot.y = before.y + (dy / apart) * GAP
        spot.roll += (before.roll - spot.roll) * ease(30, dt)
        slideAway(spot, pointer, KEEP_AWAY, dt)
      }

      // Glowing dust falls from the whole body, more of it when he flies fast.
      owed += dt * (12 + Math.min(26, this.speed * 0.05) + this.dance * 16)
      while (owed >= 1) {
        owed--
        if (this.motes.length < MOST_MOTES) this.motes.push(mote(this.body[Math.floor(random() * this.body.length)], 26 + this.dance * 50))
      }
      for (const m of this.motes) {
        m.age += dt
        m.vy += 34 * dt
        m.vx *= 1 - dt * 0.8
        m.x += (m.vx + Math.sin(this.time * 2 + m.turn) * 7) * dt
        m.y += m.vy * dt
      }
      this.motes = this.motes.filter(m => m.age < m.life && m.y < height + 10)
    },

    sparkle(at) {
      this.glow = 1
      for (let i = 0; i < 14; i++) this.motes.push(mote(at, 150))
    },

    settle() { idle = -Infinity },
  }
}
