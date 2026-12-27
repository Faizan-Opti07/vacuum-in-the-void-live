/*
 * Draws REKo as a real raccoon, facing right, on a canvas of WIDTH by HEIGHT.
 *
 * His parts (body, head, legs, tail rings) are painted once, hair by hair, and then moved like a
 * puppet. The legs are worked out from where the paws stand, so a paw stays put while he steps over it.
 */
import { css, fur, leg, mix, part, place, type Draw, type Point, type Rgb } from './fur'

export type RekoMood = 'walk' | 'look' | 'wave' | 'sniff' | 'sit'

export const WIDTH = 84
export const HEIGHT = 48
/** Pixels per second. The steps are timed to it, so his paws do not slide. */
export const PACE = 36
const GROUND = 46
const STEP_SECONDS = 0.6
const STANCE = 0.62 // Share of a step in which the paw is on the ground.
const REACH = (PACE * STEP_SECONDS * STANCE) / 2

const DARK: Rgb = [38, 34, 34]
const GREY: Rgb = [116, 110, 105]
const PALE: Rgb = [226, 220, 210]

function paintParts() {
  const coat = (y: number, top: number, bottom: number): Rgb => {
    const k = (y - top) / (bottom - top)
    return k < 0.5 ? mix([84, 78, 75], [130, 123, 116], k * 2) : mix([130, 123, 116], [104, 95, 87], k * 2 - 1)
  }
  const body = part(-13, -17, 48, 32, g => fur(g, 'M-8 2C-8.500-8-2-12.800 6-12.800 14-12.800 20-9.500 26-8 31-5 31 5 25 8.500 16 11 4 11.500-3 10-7 8.500-8 6-8 2Z', [-9, -13, 31, 12], {
    hairs: 2600, long: 3, mottled: 0.75, seed: 3, flow: (x, y) => Math.PI - 0.35 - y * 0.035 + x * 0.006, color: (_, y) => coat(y, -12.8, 11),
  }))
  const haunch = (shade: number) => part(-8, -5, 16, 20, g => fur(g, 'M-4.500-2.500C-1-5 5-3.500 5.500 1 6 6 3 10 .5 10.500-3 10.500-5.500 5-5.500 1-5.500-.5-5.200-1.800-4.500-2.500Z', [-6, -5, 6, 11], {
    hairs: 700, long: 2.4, mottled: 0.6, seed: 5, flow: () => Math.PI * 0.62, color: (_, y) => mix(coat(y, -9, 13), DARK, shade + Math.max(0, y - 5) * 0.09),
  }))
  const upperArm = (shade: number) => part(-5, -4, 10, 15, g => fur(g, 'M-3-2C-1-3.500 2-3.500 3-1.500 3.800 2 3 7 1.500 9-1 9.800-2.200 8-2.800 5-3.400 2-3.600-.5-3-2Z', [-4, -4, 4, 10], {
    hairs: 420, long: 1.9, mottled: 0.5, seed: 7, flow: () => Math.PI * 0.58, color: (_, y) => mix(coat(y, -8, 11), DARK, shade + Math.max(0, y - 2) * 0.1),
  }))
  const lower = (shade: number) => part(-4, -2, 8, 13, g => {
    const color = (): Rgb => mix([62, 56, 54], [18, 16, 17], shade)
    fur(g, 'M-1.700-1C-.6-1.800 1.100-1.600 1.700-.6 1.900 3 1.500 6 1.500 8.200L-1.300 8.200C-1.700 5-2.100 1.500-1.700-1Z', [-2.2, -2, 2.2, 8.4], { hairs: 300, long: 1.3, mottled: 0.3, seed: 9, flow: () => Math.PI / 2, color })
  })
  // Long toes, like a small hand
  const paw = (shade: number, foot: number) => part(-3, -3, 11, 6, g => {
    g.fillStyle = css(mix([44, 40, 40], [14, 13, 14], shade))
    g.beginPath(); g.ellipse(foot / 2 - 0.9, 0, foot / 2 + 0.7, 1.3, 0, 0, Math.PI * 2); g.fill()
    g.strokeStyle = css([92, 84, 82], 0.8 - shade * 0.6); g.lineWidth = 0.26
    for (const x of [0.52, 0.72, 0.9]) { g.beginPath(); g.moveTo(foot * x - 0.6, -0.4); g.lineTo(foot * x + 0.1, 0.9); g.stroke() }
  })
  const ring = (color: Rgb, seed: number) => part(-7, -8, 14, 16, g => fur(g, 'M-3-4.200C0-5 3-4.800 3.400-4 4-1.500 4 1.500 3.400 4 1 5-2 4.800-3 4.200-3.600 1.500-3.600-1.500-3-4.200Z', [-4, -5, 4, 5], {
    hairs: 460, long: 2.6, mottled: 0.4, seed, flow: (_, y) => y * 0.11, color: (_, y) => mix(color, DARK, Math.max(0, y) * 0.07),
  }))

  const head = part(-14, -15, 32, 28, g => {
    const ear = (x: number, y: number, size: number, lean: number) => {
      g.save(); g.translate(x, y); g.rotate(lean); g.scale(size, size)
      fur(g, 'M-3 3C-4-1.500-1.800-4 .2-4 2.400-3.800 3.600-1 3 3Z', [-4, -4, 4, 3], { hairs: 260, long: 1.1, mottled: 0.25, seed: 11, flow: () => -Math.PI / 2, color: () => [198, 191, 182] })
      fur(g, 'M-1.700 3C-2.300-.5-1-2.400.1-2.400 1.600-2.300 2.200 0 1.800 3Z', [-3, -3, 3, 3], { hairs: 160, long: 1, mottled: 0.3, seed: 12, flow: () => -Math.PI / 2, color: () => [74, 62, 62] })
      g.restore()
    }
    const away = (x: number, y: number) => Math.atan2(y - 2, x - 7)
    ear(4.6, -8.6, 0.8, 0.25)
    fur(g, 'M-2-9C4-9.400 8.500-6 9.200-1.500 9.500 4.500 5 8.800-1 9-7.500 9-11.200 5-10.600.2-10.200-5-7-8.700-2-9Z', [-12, -10, 10, 10], {
      hairs: 1500, long: 2.3, mottled: 0.6, seed: 13, flow: away, color: (x, y) => mix(mix([104, 98, 94], GREY, (y + 9) / 8), [196, 188, 178], (y - 1 - x * 0.1) / 5),
    })
    ear(-5, -8, 1.05, -0.35)
    // Pale brow and cheek, with the black mask between them
    fur(g, 'M-10-1.500C-7-5-2-5.600 2-4.300 4.500-3.500 5-2 4-1.500 0-2.600-5-2-9 1.500Z', [-11, -6, 6, 2], { hairs: 420, long: 1.7, mottled: 0.12, seed: 17, flow: away, color: () => PALE })
    fur(g, 'M6.500-3.600C8-4 9-3 9.300-2L7.500-1.900Z', [6, -4, 10, -1], { hairs: 60, long: 1, mottled: 0.1, seed: 18, flow: () => -0.4, color: () => PALE })
    fur(g, 'M-9.500 3.500C-7.500-.5-3.500-2.700.5-2.300 3.500-2 5-.8 5.200 1.200 4.500 3 2 3.300 0 3.700-3 4.300-5.500 7-8.500 6.800-9.800 6-10 4.800-9.500 3.500Z', [-11, -3, 6, 7], { hairs: 620, long: 1.5, mottled: 0.12, seed: 19, flow: away, color: () => [30, 27, 28] })
    fur(g, 'M6.300-1.900C8-2.500 9.500-1.500 9.600.2 9.500 1.700 7.800 2 6.700 1.300Z', [6, -3, 10, 2], { hairs: 120, long: 0.9, mottled: 0.12, seed: 20, flow: () => 0, color: () => [30, 27, 28] })
    // Muzzle, the dark line down the nose, and the nose
    fur(g, 'M4 2C6.500.3 10 .6 12.500 2 14 3.200 13.600 5 12 5.900 9 7.700 4.500 8.200 2 6.600 1 5 2 3 4 2Z', [1, 0, 14, 8.5], { hairs: 520, long: 1.1, mottled: 0.12, seed: 23, flow: () => Math.PI - 0.5, color: (_, y) => mix([238, 233, 225], [176, 166, 156], (y - 4.5) / 4) })
    fur(g, 'M4.300-8.500C6-8 6.600-4 7.600-1 8.700 1 10.500 1.300 12 2L11 2.900C8.500 2.600 6.800 1.700 5.800-.3 4.900-3 4-5.500 4.300-8.500Z', [4, -9, 12, 3], { hairs: 260, long: 1, mottled: 0.2, seed: 29, flow: () => -Math.PI * 0.62, color: () => [52, 47, 46] })
    g.fillStyle = '#131112'
    g.beginPath(); g.ellipse(12.8, 2.9, 1.65, 1.3, 0.25, 0, Math.PI * 2); g.fill()
    g.fillStyle = 'rgba(255,255,255,.55)'
    g.beginPath(); g.ellipse(12.6, 2.2, 0.6, 0.25, 0.2, 0, Math.PI * 2); g.fill()
    g.strokeStyle = '#3a3030'; g.lineWidth = 0.4
    g.beginPath(); g.moveTo(12.6, 4.2); g.quadraticCurveTo(12, 5.7, 10.400 , 5.8); g.quadraticCurveTo(8.500, 6, 7, 5.300); g.stroke()
    g.strokeStyle = 'rgba(245,242,236,.6)'; g.lineWidth = 0.14
    for (const [y, dy] of [[4, -1], [4.500, 0.6], [5, 2.200]]) { g.beginPath(); g.moveTo(9.5, y); g.quadraticCurveTo(5, y + dy * 0.4, 0.5, y + dy * 1.6); g.stroke() }
  })
  return {
    body, head,
    near: { thigh: haunch(0), arm: upperArm(0), lower: lower(0), hindPaw: paw(0, 5.4), frontPaw: paw(0, 4.4) },
    far: { thigh: haunch(0.45), arm: upperArm(0.5), lower: lower(0.7), hindPaw: paw(0.7, 5.4), frontPaw: paw(0.7, 4.4) },
    rings: [ring([176, 165, 150], 31), ring([46, 41, 40], 37)],
  }
}
let painted: ReturnType<typeof paintParts> | null = null
const parts = () => painted ??= paintParts()

interface Pose { x: number; y: number; pitch: number; head: number; headX: number; headY: number; tail: number; curl: number; feet: number; lift: number }
const poses: Record<RekoMood, Pose> = {
  walk: { x: 35.5, y: 28, pitch: 0.02, head: 0.06, headX: 0, headY: 1.5, tail: 0.5, curl: 0.05, feet: 0, lift: 0 },
  look: { x: 35.5, y: 28, pitch: -0.05, head: -0.1, headX: -0.5, headY: -1, tail: 0.62, curl: 0.07, feet: 0, lift: 0 },
  sniff: { x: 35.5, y: 28.5, pitch: 0.13, head: 0.5, headX: 0, headY: 5, tail: 0.4, curl: 0.03, feet: 0, lift: 0 },
  sit: { x: 33.5, y: 35, pitch: -0.44, head: 0, headX: -2.5, headY: 1.5, tail: 0.32, curl: -0.03, feet: 5, lift: 0 },
  wave: { x: 33.5, y: 35.5, pitch: -0.62, head: -0.06, headX: -4, headY: 2.5, tail: 0.32, curl: -0.03, feet: 5, lift: 1 },
}

export function createRaccoon(mood: RekoMood = 'look') {
  const pose = { ...poses[mood] }
  let time = Math.random() * 9
  let step = 0
  let walking = mood === 'walk' ? 1 : 0
  let blink = 2

  /** `offset` spreads the four paws over one step, in the order in which a raccoon moves them. */
  const foot = (rest: number, offset: number): [number, number, number] => {
    const at = (step + offset) % 1
    const swing = Math.max(0, (at - STANCE) / (1 - STANCE))
    const smooth = swing * swing * (3 - 2 * swing)
    const along = at < STANCE ? REACH - (2 * REACH * at) / STANCE : -REACH + 2 * REACH * smooth
    const up = Math.sin(Math.PI * swing)
    return [rest + along * walking, GROUND - 1.3 - up * 3.8 * walking, up * 0.5 * walking]
  }

  return {
    draw(g: Draw, next: RekoMood, seconds: number) {
      const { body, head, near, far, rings } = parts()
      const ease = 1 - Math.exp(-seconds * 8)
      const goal = poses[next]
      for (const key of Object.keys(pose) as Array<keyof Pose>) pose[key] += (goal[key] - pose[key]) * ease
      walking += ((next === 'walk' ? 1 : 0) - walking) * ease
      time += seconds
      step = (step + (seconds / STEP_SECONDS) * (next === 'walk' ? 1 : 0)) % 1
      blink -= seconds
      if (blink < -0.14) blink = 1.6 + Math.random() * 3.6

      const breath = Math.sin(time * 2.4)
      const bob = Math.sin(step * Math.PI * 4) * 0.55 * walking
      const y = pose.y + bob
      const turn = pose.pitch + Math.sin(step * Math.PI * 4 + 1) * 0.018 * walking
      const spot = (px: number, py: number): Point => [pose.x + px * Math.cos(turn) - py * Math.sin(turn), y + px * Math.sin(turn) + py * Math.cos(turn)]

      // His shadow on the ground
      g.fillStyle = 'rgba(0,0,0,.26)'
      g.beginPath(); g.ellipse(pose.x + 11, GROUND + 0.4, 26, 1.7, 0, 0, Math.PI * 2); g.fill()

      // Tail: rings along a curve that sways like a rope
      let angle = Math.PI - pose.tail
      let [tx, ty] = spot(-6.500, 0.5)
      const chain = Array.from({ length: 9 }, (_, i) => {
        angle += pose.curl + Math.sin(time * (2 + 2.5 * walking) - i * 0.55) * (0.05 + 0.02 * walking)
        const thick = [0.72, 0.88, 0.98, 1.02, 1, 0.94, 0.84, 0.7, 0.5][i]
        ty = Math.min(ty, GROUND - 4.2 * thick)
        const link = { x: tx, y: ty, angle, thick, tone: i % 2 }
        tx += Math.cos(angle) * 2.8
        ty += Math.sin(angle) * 2.8
        return link
      })
      for (const link of chain.reverse()) { g.save(); g.translate(link.x, link.y); g.rotate(link.angle); g.scale(0.9, link.thick); place(g, rings[link.tone]); g.restore() }

      const hip = spot(1, 4)
      const shoulder = spot(22, 3)
      const hindRest = pose.x + 0.5 + pose.feet
      const frontRest = Math.max(pose.x + 21, shoulder[0] - 1)
      const paw = (side: number, offset: number): [Point, number] => {
        const [x, py, tilt] = foot(frontRest + side, offset)
        const wave = side ? Math.sin(time * 9) : 0
        const raised: Point = side ? [shoulder[0] + 15 - Math.abs(wave), shoulder[1] - 2 + wave * 3.4] : [shoulder[0] + 6.500, shoulder[1] + 8]
        return [[x + (raised[0] - x) * pose.lift, py + (raised[1] - py) * pose.lift], tilt - pose.lift * (side ? 1.1 : -0.7)]
      }
      const hind = (side: number, offset: number, set: typeof near) => { const [x, py, tilt] = foot(hindRest + side, offset); leg(g, set.thigh, set.lower, set.hindPaw, [hip[0] + side, hip[1]], [x, py], [8.500, 9], -1, tilt) }
      const front = (side: number, offset: number, set: typeof near) => { const [at, tilt] = paw(side, offset); leg(g, set.arm, set.lower, set.frontPaw, [shoulder[0] + side, shoulder[1]], at, [8, 9], 1, tilt) }

      hind(1.5, 0.5, far)
      front(1.5, 0.75, far)
      g.save(); g.translate(pose.x, y); g.rotate(turn); g.scale(1, 1 + breath * 0.012); place(g, body); g.restore()
      hind(0, 0, near)
      front(0, 0.25, near)

      const [hx, hy] = spot(30, -4)
      const nod = next === 'sniff' ? Math.sin(time * 13) * 0.05 : Math.sin(time * 0.9) * 0.05 + Math.sin(time * 0.37) * 0.04
      g.save()
      g.translate(hx + pose.headX, hy + pose.headY + Math.sin(step * Math.PI * 4 + 2) * 0.5 * walking)
      g.rotate(pose.head + nod)
      place(g, head)
      eyes(g, blink < 0)
      g.restore()
    },
    /** Only his face, for small places next to his name. */
    drawFace(g: Draw, seconds: number) {
      time += seconds
      blink -= seconds
      if (blink < -0.14) blink = 1.6 + Math.random() * 3.6
      g.rotate(Math.sin(time * 0.9) * 0.05)
      place(g, parts().head)
      eyes(g, blink < 0)
    },
  }
}

function eyes(g: Draw, closed: boolean) {
  for (const [x, y, size] of [[1.700, 0.3, 1.5], [7.800, -0.4, 1.05]]) {
    if (closed) {
      g.strokeStyle = '#6d615c'; g.lineWidth = 0.4
      g.beginPath(); g.moveTo(x - size, y); g.quadraticCurveTo(x, y + size * 0.8, x + size, y); g.stroke()
      continue
    }
    g.fillStyle = '#8a7466'; g.beginPath(); g.ellipse(x, y, size * 1.12, size * 1.05, 0, 0, Math.PI * 2); g.fill()
    g.fillStyle = '#0b0809'; g.beginPath(); g.arc(x + 0.1, y, size * 0.92, 0, Math.PI * 2); g.fill()
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x + size * 0.32, y - size * 0.36, size * 0.24, 0, Math.PI * 2); g.fill()
  }
}
