import { hexToRgb, type Rgb } from '@/shared/theme/scenes/util'
import type { SceneId } from '@/shared/theme/theme'
import type { Dragon } from './dragon'

/*
 * Hun-Tiandi is a Chinese dragon (long). His shape follows the "nine resemblances" written down in
 * the Han dynasty: a stag's antlers, a camel's head, a snake's neck, a clam's belly, a carp's
 * scales, an eagle's claws, a tiger's soles and a cow's ears. His wings are plumes that stream back
 * from the shoulders, as on old tomb tiles, not the skin wings of a western dragon.
 *
 * He is a flat drawing that behaves like a round one. Every part sits at an angle around his body
 * (0 is his back, half a turn is his belly) and `roll` turns them all, so when he changes direction
 * they slide over his back. Nothing is ever mirrored, which is what keeps his turns smooth.
 */

export interface DragonColors { main: Rgb; second: Rgb; dark: Rgb; pale: Rgb; bone: Rgb }
type Draw = CanvasRenderingContext2D
type Point = [number, number]

const mix = (a: Rgb, b: Rgb, share: number): Rgb => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * share)) as Rgb
const css = (color: Rgb, alpha = 1) => `rgba(${color.join(',')},${alpha})`
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

/** His colours always come from the active theme. */
export function dragonColors(accent: string, accent2: string): DragonColors {
  const main = hexToRgb(accent)
  const second = hexToRgb(accent2)
  const pale = mix(main, [255, 255, 255], 0.68)
  return { main, second, dark: mix(main, [8, 12, 26], 0.8), pale, bone: mix(pale, [240, 216, 168], 0.6) }
}

/** Light falls from the top left of the screen. `out` is -1 to 1 across a round part, (ux, uy) the way across. */
const lightOn = (out: number, ux: number, uy: number) =>
  Math.max(0, out * (ux * -0.4 + uy * -0.72) + Math.sqrt(Math.max(0, 1 - out * out)) * 0.57)
const lit = (base: Rgb, dark: Rgb, light: number) =>
  light < 0.62 ? mix(dark, base, 0.2 + light * 1.24) : mix(base, [255, 255, 255], (light - 0.62) * 1.1)

/** Half the body's thickness: slim neck, strong chest, long waist and a thin tail. */
function girth(t: number) {
  if (t < 0.24) return 5 + 2.5 * Math.sin((t / 0.24) * (Math.PI / 2))
  return 0.8 + 6.7 * Math.pow(1 - (t - 0.24) / 0.76, 0.85)
}

/** The body as a smooth curve with a slow swimming wave, plus the direction across it at every point. */
function spine(dragon: Dragon) {
  const { body, time } = dragon
  const last = body.length - 1
  const swimming = body.map((spot, i) => {
    const a = body[Math.max(0, i - 1)]
    const b = body[Math.min(last, i + 1)]
    const length = Math.hypot(a.x - b.x, a.y - b.y) || 1
    const wave = Math.sin(time * 2.5 - i * 0.31) * 7 * Math.min(1, i / 16)
    return { x: spot.x + ((a.y - b.y) / length) * wave, y: spot.y - ((a.x - b.x) / length) * wave, roll: spot.roll }
  })
  // One extra point between every two (Catmull-Rom), so tight turns have no corners.
  const points = swimming.flatMap((p1, i) => {
    if (i === last) return [p1]
    const p0 = swimming[Math.max(0, i - 1)]
    const p2 = swimming[i + 1]
    const p3 = swimming[Math.min(last, i + 2)]
    return [p1, { x: (9 * (p1.x + p2.x) - p0.x - p3.x) / 16, y: (9 * (p1.y + p2.y) - p0.y - p3.y) / 16, roll: (p1.roll + p2.roll) / 2 }]
  })
  return points.map((point, i) => {
    const a = points[Math.max(0, i - 1)]
    const b = points[Math.min(points.length - 1, i + 1)]
    const length = Math.hypot(a.x - b.x, a.y - b.y) || 1
    const fx = (a.x - b.x) / length
    const fy = (a.y - b.y) / length
    // (fx, fy) points to the head; (ux, uy) points across, to his left-hand side on screen.
    return { ...point, fx, fy, ux: fy, uy: -fx, r: girth(i / (points.length - 1)) }
  })
}
type Bone = ReturnType<typeof spine>[number]

/** A spot near a bone: `along` towards the head, `out` from the middle, at `angle` around the body. */
const spot = (b: Bone, along: number, out: number, angle: number): Point => {
  const across = out * Math.cos(b.roll + angle)
  return [b.x + b.fx * along + b.ux * across, b.y + b.fy * along + b.uy * across]
}

/** A lock of hair, a feather or a claw: narrow root, fullest at `via`, ending in a fine point. */
function lock(ctx: Draw, root: Point, via: Point, tip: Point, width: number, fill: string) {
  const length = Math.hypot(tip[0] - root[0], tip[1] - root[1]) || 1
  const nx = -(tip[1] - root[1]) / length
  const ny = (tip[0] - root[0]) / length
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(root[0] + nx * width * 0.25, root[1] + ny * width * 0.25)
  ctx.quadraticCurveTo(via[0] + nx * width * 0.75, via[1] + ny * width * 0.75, ...tip)
  ctx.quadraticCurveTo(via[0] - nx * width * 0.75, via[1] - ny * width * 0.75, root[0] - nx * width * 0.25, root[1] - ny * width * 0.25)
  ctx.fill()
}

/** Points along a smooth curve through all the given ones. */
function curve(through: Point[], steps: number): Point[] {
  const at = (i: number) => through[Math.max(0, Math.min(through.length - 1, i))]
  return Array.from({ length: (through.length - 1) * steps + 1 }, (_, n) => {
    const i = Math.min(through.length - 2, Math.floor(n / steps))
    const t = n / steps - i
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    return [0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)) as Point
  })
}

/** Flowing hair at the end of the tail. */
function drawTailHair(ctx: Draw, bones: Bone[], colors: DragonColors, time: number) {
  const end = bones[bones.length - 3]
  for (const [i, spread] of [-1, 1, -0.55, 0.55, 0].entries()) {
    const sway = Math.sin(time * 2.6 - i * 0.7) * 2.5
    const length = 25 - Math.abs(spread) * 9
    const at = (along: number, side: number): Point => [end.x - end.fx * along + end.ux * side, end.y - end.fy * along + end.uy * side]
    lock(ctx, at(0, spread), at(length * 0.5, spread * 9), at(length, spread * 5 + sway), 4, css(mix(colors.second, i % 2 ? colors.dark : colors.pale, i === 4 ? 0.4 : 0.22)))
  }
}

/** Plumes that stream back from one shoulder. `side` 1 is nearest us when he faces right, -1 the other. */
function drawWing(ctx: Draw, bone: Bone, colors: DragonColors, beat: number, side: 1 | -1, front: boolean) {
  const root = side * 0.75
  const near = Math.sin(bone.roll + root)
  if (near > 0.3 !== front) return
  const plumes = [[17, 9, 3.6], [25, 13, 4], [32, 18, 4.2], [37, 25, 4]]
  plumes.forEach(([length, rise, width], i) => {
    const lift = Math.sin(beat - i * 0.35)
    const angle = side * (0.6 - lift * 0.22)
    const from = spot(bone, 3 - i, bone.r * 0.55, root)
    const via = spot(bone, -length * 0.3, bone.r + rise * 0.95 + lift * 2, angle)
    const tip = spot(bone, -length, bone.r + rise * 0.8 + lift * 5, angle)
    const tone = mix(mix(colors.second, colors.pale, i * 0.12), colors.dark, front ? 0.05 : 0.42)
    lock(ctx, from, via, tip, width + 1.4, css(mix(tone, colors.dark, 0.6)))
    lock(ctx, from, via, tip, width, css(tone))
  })
}

/** One muscular leg with eagle claws. Front legs reach ahead, hind legs trail behind. */
function drawLeg(ctx: Draw, bone: Bone, colors: DragonColors, base: Rgb, beat: number, hind: boolean, side: 1 | -1, front: boolean) {
  const hip = side * 1.95
  if (Math.sin(bone.roll + hip) > 0 !== front) return
  const down = side * 2.45
  const swing = Math.sin(beat * 0.6 + (hind ? 2 : 0) + (side > 0 ? 0 : 1.7)) * 2
  const r = bone.r
  const joints = hind
    ? [spot(bone, 1, r * 0.35, hip), spot(bone, 5 + swing * 0.5, r + 4.5, down), spot(bone, -5 + swing, r + 8.5, down), spot(bone, -10 + swing, r + 11, down)]
    : [spot(bone, 0, r * 0.35, hip), spot(bone, -6 + swing * 0.5, r + 4.5, down), spot(bone, 4 + swing, r + 8, down), spot(bone, 9 + swing, r + 9.5, down)]
  const shade = front ? 0 : 0.45
  const skin = mix(base, colors.dark, shade)
  const [, elbow, wrist, paw] = joints
  // Hair streams from the elbow.
  for (const away of [0, 1]) {
    lock(ctx, elbow, spot(bone, -10 - away * 2, r + 6 - away * 3, down), spot(bone, -18 + away * 4, r + 8 - away * 5, down), 2.8, css(mix(colors.second, colors.dark, shade + 0.1)))
  }
  // Thick at the thigh, slim at the ankle
  const line = curve(joints, 5)
  const limb = (extra: number, fill: string | CanvasGradient) => {
    const edge = (sign: number): Point[] => line.map(([px, py], i) => {
      const [before, after] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]]
      const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1
      const t = i / (line.length - 1)
      const half = 1.35 + 2.5 * Math.pow(1 - t, 1.3) + 0.5 * Math.exp(-(((t - 0.36) / 0.1) ** 2)) + extra
      return [px - ((after[1] - before[1]) / length) * half * sign, py + ((after[0] - before[0]) / length) * half * sign]
    })
    ctx.fillStyle = fill
    ctx.beginPath()
    for (const point of [...edge(1), ...edge(-1).reverse()]) ctx.lineTo(...point)
    ctx.closePath()
    ctx.fill()
    for (const [[px, py], size] of [[joints[0], 3.85], [paw, 1.7]] as [Point, number][]) { // Round hip and sole
      ctx.beginPath()
      ctx.arc(px, py, size + extra, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const light = ctx.createLinearGradient(elbow[0] - 4, elbow[1] - 9, elbow[0] + 3, elbow[1] + 5)
  for (const [at, bright] of [[0, 0.85], [0.45, 0.55], [1, 0.12]]) light.addColorStop(at, css(lit(skin, colors.dark, bright)))
  // Five claws, the number that belongs to the emperor's dragon. Each is a toe with a hooked talon.
  const ahead = Math.atan2(paw[1] - wrist[1], paw[0] - wrist[0])
  const toes = (extra: number, toe: string, talon: string) => {
    for (const turn of [-0.8, -0.28, 0.24, 0.76, 2.6]) {
      const long = turn > 2 ? 2.4 : 3.6
      const reach = (far: number, bent: number): Point => [paw[0] + Math.cos(ahead + bent) * far, paw[1] + Math.sin(ahead + bent) * far]
      ctx.strokeStyle = toe
      ctx.lineWidth = 1.5 + extra
      ctx.beginPath()
      ctx.moveTo(...paw)
      ctx.lineTo(...reach(long, turn))
      ctx.stroke()
      lock(ctx, reach(long - 0.4, turn), reach(long + 1.7, turn), reach(long + 3.4, turn + (hind ? -0.3 : 0.3) * (Math.cos(bone.roll) > 0 ? 1 : -1)), 1.3 + extra, talon)
    }
  }
  const ink = css(mix(skin, colors.dark, 0.85))
  toes(0.9, ink, ink)
  limb(0.55, ink)
  limb(0, light)
  toes(0, css(mix(skin, colors.dark, 0.18)), css(mix(colors.bone, colors.dark, shade)))
}

/** Where the belly starts, measured around the body from the middle of the back. */
const BELLY = 1.8

function drawBody(ctx: Draw, bones: Bone[], tones: Rgb[], colors: DragonColors) {
  const last = bones.length - 1
  // A thin dark edge, like an ink line
  ctx.beginPath()
  bones.forEach((b, i) => ctx[i ? 'lineTo' : 'moveTo'](b.x + b.ux * (b.r + 0.6), b.y + b.uy * (b.r + 0.6)))
  for (let i = last; i >= 0; i--) ctx.lineTo(bones[i].x - bones[i].ux * (bones[i].r + 0.6), bones[i].y - bones[i].uy * (bones[i].r + 0.6))
  ctx.fillStyle = css(mix(colors.main, colors.dark, 0.85))
  ctx.fill()

  // Round, lit skin in short pieces
  for (let i = last - 1; i >= 0; i--) {
    const [a, b] = [bones[i], bones[i + 1]]
    const skin = ctx.createLinearGradient(a.x + a.ux * a.r, a.y + a.uy * a.r, a.x - a.ux * a.r, a.y - a.uy * a.r)
    for (const out of [1, 0.55, 0, -0.55, -1]) skin.addColorStop((1 - out) / 2, css(lit(tones[i], colors.dark, lightOn(out, a.ux, a.uy))))
    ctx.beginPath()
    ctx.moveTo(a.x + a.ux * a.r, a.y + a.uy * a.r)
    ctx.lineTo(b.x + b.ux * b.r, b.y + b.uy * b.r)
    ctx.lineTo(b.x - b.ux * b.r, b.y - b.uy * b.r)
    ctx.lineTo(a.x - a.ux * a.r, a.y - a.uy * a.r)
    ctx.closePath()
    ctx.fillStyle = skin
    ctx.fill()
    ctx.strokeStyle = skin // Closes the hairline gaps between pieces.
    ctx.lineWidth = 0.6
    ctx.stroke()
  }

  // The back is darker than the flanks.
  ctx.fillStyle = css(colors.dark, 0.2)
  for (const wide of [0.95, 0.55]) {
    ctx.beginPath()
    const reach = (b: Bone, side: number) => b.r * Math.cos(Math.max(0, Math.min(Math.PI, b.roll + side * wide)))
    bones.forEach(b => ctx.lineTo(b.x + b.ux * reach(b, -1), b.y + b.uy * reach(b, -1)))
    for (let i = last; i >= 0; i--) ctx.lineTo(bones[i].x + bones[i].ux * reach(bones[i], 1), bones[i].y + bones[i].uy * reach(bones[i], 1))
    ctx.fill()
  }

  // Belly plates, seen along whichever edge the belly has rolled to
  const plated = bones.slice(0, Math.round(last * 0.86))
  for (const edge of [1, -1]) {
    const start = (b: Bone) => (edge > 0 ? (b.roll - BELLY > 0 ? Math.cos(b.roll - BELLY) : 1) : (b.roll + BELLY < Math.PI ? Math.cos(b.roll + BELLY) : -1))
    if (!plated.some(b => Math.abs(start(b)) < 0.98)) continue
    ctx.beginPath()
    plated.forEach(b => ctx.lineTo(b.x + b.ux * b.r * start(b), b.y + b.uy * b.r * start(b)))
    for (let i = plated.length - 1; i >= 0; i--) ctx.lineTo(plated[i].x + plated[i].ux * plated[i].r * edge, plated[i].y + plated[i].uy * plated[i].r * edge)
    ctx.fillStyle = css(mix(colors.bone, colors.main, 0.15), 0.82)
    ctx.fill()
    ctx.strokeStyle = css(colors.dark, 0.5)
    ctx.lineWidth = 0.6
    ctx.beginPath()
    for (const b of plated) {
      if (Math.abs(start(b)) > 0.95) continue
      ctx.moveTo(b.x + b.ux * b.r * start(b), b.y + b.uy * b.r * start(b))
      ctx.lineTo(b.x + b.ux * b.r * edge - b.fx, b.y + b.uy * b.r * edge - b.fy)
    }
    ctx.stroke()
  }

  // Carp scales: rows of small arcs, each row shifted half a scale. They get smaller towards the tail.
  const scales = (shift: number, color: string, width: number) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    for (let i = 3; i < last * 0.9; i += 2) {
      const b = bones[i]
      const half = 0.29
      for (let row = -3; row <= 3; row++) {
        const angle = row * 0.58 + (i % 4 === 1 ? 0.29 : 0)
        if (Math.abs(angle) > BELLY - 0.1 || Math.sin(b.roll + angle) < 0.12) continue
        ctx.moveTo(...spot(b, 1.4 + shift, b.r, angle - half))
        ctx.bezierCurveTo(...spot(b, -2.9 + shift, b.r, angle - half), ...spot(b, -2.9 + shift, b.r, angle + half), ...spot(b, 1.4 + shift, b.r, angle + half))
      }
    }
    ctx.stroke()
  }
  scales(0.8, css(mix(colors.main, [255, 255, 255], 0.7), 0.3), 0.6)
  scales(0, css(colors.dark, 0.62), 0.7)

  // A low ridge of hair lying along the back
  const ridge = css(mix(colors.second, colors.dark, 0.1))
  for (let i = Math.round(last * 0.93); i > 5; i -= 3) {
    const b = bones[i]
    const high = 2.7 * Math.min(1, i / 14, (last - i) / 16)
    lock(ctx, spot(b, 3, b.r - 0.9, 0), spot(b, -2.5, b.r + high * 0.75, 0), spot(b, -9.5, b.r + high + Math.sin(i + b.roll) * 0.4, 0), 2.7, ridge)
  }
}

/** The skull seen from the side: [forwards, height above the middle, depth below it, half the width]. */
const SKULL = [[-8, 3.4, 4, 4], [-4, 6.8, 5, 6], [1, 8.4, 5, 6.8], [5, 8.4, 4.2, 6.6], [8.5, 5.6, 3.4, 5.4], [13, 4.4, 2.6, 4.7], [17.5, 5.4, 2.4, 5], [21.5, 5.8, 2, 4.8], [24.5, 2.6, 0.8, 2.4]]
/** The lower jaw: [forwards, where it starts below the middle, where it ends, half the width]. */
const JAW = [[-4, 0, 7.4, 5.4], [2, 2.4, 8, 5.2], [8, 3.4, 7.4, 4.2], [13, 3.8, 6.8, 3.6], [18, 3.8, 6.4, 3], [21, 4, 5.2, 1.4]]

/** Draws a smooth closed line through the upper points and back through the lower ones. */
function closed(ctx: Draw, upper: Point[], lower: Point[]) {
  const loop = [...upper, ...lower.reverse()]
  const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  ctx.beginPath()
  ctx.moveTo(...middle(loop[loop.length - 1], loop[0]))
  loop.forEach((point, i) => ctx.quadraticCurveTo(...point, ...middle(point, loop[(i + 1) % loop.length])))
  ctx.closePath()
}

/** Drawn facing right with the neck at (0, 0), then turned to where he is looking. */
function drawHead(ctx: Draw, dragon: Dragon, bones: Bone[], colors: DragonColors) {
  const { time, glow, heading } = dragon
  const { x, y, roll } = dragon.body[0]
  /** Something at `angle` around the head: how far up the screen it is, and how much it faces us. */
  const place = (angle: number) => ({ up: -Math.cos(roll + angle), near: Math.sin(roll + angle) })
  const top = place(0).up
  const wide = Math.sin(roll)
  // Hair hangs along the neck, so it follows when the head turns first.
  const neck = bones[12]
  const bend = Math.max(-1, Math.min(1, wrap(Math.atan2(neck.fy, neck.fx) - heading)))
  const trail = (px: number, py: number, share: number): Point => {
    const turn = bend * share
    return [px * Math.cos(turn) - py * Math.sin(turn), px * Math.sin(turn) + py * Math.cos(turn)]
  }
  const ink = css(mix(colors.main, colors.dark, 0.9))

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(heading)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  // Stag's antlers: one long beam swept back, one tine
  const antler = (angle: number, front: boolean) => {
    const { up, near } = place(angle)
    if (near > 0.3 !== front) return
    const beam = (extra: number, color: string) => {
      ctx.strokeStyle = color
      for (const [width, from, via, to] of [
        [2.5, [1, up * 6], [-4, up * 11], [-11, up * 12.5]],
        [1.7, [-11, up * 12.5], [-18, up * 14], [-24, up * 19]],
        [1.5, [-9, up * 12.2], [-12, up * 16], [-11, up * 20]],
      ] as [number, Point, Point, Point][]) {
        ctx.lineWidth = width + extra
        ctx.beginPath()
        ctx.moveTo(...from)
        ctx.quadraticCurveTo(...via, ...to)
        ctx.stroke()
      }
    }
    beam(1.1, ink)
    beam(0, css(mix(colors.bone, colors.dark, front ? 0.04 : 0.38)))
  }
  const ear = (angle: number, front: boolean) => {
    const { up, near } = place(angle)
    if (near > 0.3 !== front) return
    const flick = Math.sin(time * 1.7) * 0.8
    lock(ctx, [-2, up * 6], [-7, up * 11 + flick], [-14, up * 9 + flick], 5.4, ink)
    lock(ctx, [-2.4, up * 6], [-7, up * 10.6 + flick], [-12.6, up * 8.9 + flick], 3.4, css(mix(colors.main, colors.dark, front ? 0.15 : 0.5)))
  }
  const whisker = (angle: number, front: boolean) => {
    const { up, near } = place(angle)
    if (near > 0 !== front) return
    const wave = (late: number) => Math.sin(time * 2.1 - late + angle) * 3
    ctx.strokeStyle = css(mix(colors.bone, colors.dark, front ? 0 : 0.4))
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.moveTo(20.5, up * 3.4)
    ctx.bezierCurveTo(32, up * 9 + wave(0), 23, up * 21 + wave(0.8), ...trail(6, up * 19 + wave(1.5), 0.5))
    ctx.quadraticCurveTo(...trail(-9, up * 17 + wave(2.2), 0.8), ...trail(-27, up * 24 + wave(3), 1))
    ctx.stroke()
  }

  whisker(1.7, false)
  whisker(-1.7, false)
  antler(0.5, false)
  antler(-0.5, false)
  ear(1.05, false)
  ear(-1.05, false)

  // Mane: long soft locks from the back of the skull and the cheeks
  const locks = [-2.4, 2.4, -1.95, 1.95, -1.5, 1.5, -1.05, 1.05, -0.6, 0.6, -0.2, 0.2]
  locks.map((angle, i) => ({ i, ...place(angle) })).sort((a, b) => a.near - b.near).forEach(({ i, up, near }) => {
    const length = 22 + ((i * 5) % 7) * 2
    const sway = Math.sin(time * 2.3 - i * 0.9) * 2.4
    const tone = mix(mix(colors.second, colors.pale, i % 2 ? 0.3 : 0.05), colors.dark, near > 0 ? 0.08 : 0.45)
    const via = trail(-length * 0.5, up * 11 + sway * 0.4, 0.5)
    const tip = trail(-length, up * 9 + sway, 1)
    lock(ctx, [-3, up * 5], via, tip, 4.3, css(mix(tone, colors.dark, 0.55)))
    lock(ctx, [-3, up * 5], via, tip, 3.1, css(tone))
  })

  // Light comes from the top left of the screen, however the head is turned.
  const sky = { x: -0.4 * Math.cos(heading) - 0.9 * Math.sin(heading), y: 0.4 * Math.sin(heading) - 0.9 * Math.cos(heading) }
  const skin = ctx.createLinearGradient(9 + sky.x * 9, sky.y * 9, 9 - sky.x * 9, -sky.y * 9)
  for (const [at, light] of [[0, 0.95], [0.35, 0.68], [0.65, 0.42], [1, 0.05]]) skin.addColorStop(at, css(lit(mix(colors.main, colors.dark, 0.06), colors.dark, light)))

  // Lower jaw and beard. The mouth opens a little as he breathes, and more after a click.
  const gape = 0.17 + Math.sin(time * 1.6) * 0.04 + glow * 0.14
  const drop = (px: number) => Math.max(0, px + 3) * gape
  for (const [i, back] of [0, 3, 6, 9, 12].entries()) {
    const sway = Math.sin(time * 2.4 - i) * 1.6
    const from: Point = [18 - back, -top * (5.4 + drop(18 - back))]
    lock(ctx, from, [from[0] - 3, from[1] - top * 7], [from[0] - 11 + sway, from[1] - top * (11 - i * 1.3)], 2.3, css(mix(colors.second, i % 2 ? colors.dark : colors.pale, 0.2)))
  }
  const jaw = (sign: number): Point[] => JAW.map(([px, from, to, half]) => {
    const middle = -top * ((from + to) / 2 + drop(px))
    return [px, middle + sign * Math.hypot((top * (to - from)) / 2, half * wide * 0.8)]
  })
  // The dark inside of the mouth
  ctx.fillStyle = css([92, 22, 34])
  ctx.beginPath()
  for (const [px, py] of [[1, 1], [20, 1], [19, 4.4 + drop(19)], [10, 4.6 + drop(10)], [1, 4]]) ctx.lineTo(px, -top * py)
  ctx.fill()
  closed(ctx, jaw(-1), jaw(1))
  ctx.fillStyle = css(mix(colors.main, colors.dark, 0.38))
  ctx.fill()
  ctx.strokeStyle = ink
  ctx.lineWidth = 0.9
  ctx.stroke()

  // Skull: flat brow, long muzzle and a raised nose
  const above = SKULL.map(([px, up, , half]): Point => [px, -Math.hypot(up * top, half * wide)])
  const below = SKULL.map(([px, , down, half]): Point => [px, Math.hypot(down * top, half * wide)])
  // While he is seen from above, "above" and "below" are the same size, so swapping them is invisible.
  const flip = (points: Point[]): Point[] => points.map(([px, py]) => [px, -py])
  if (top < 0) closed(ctx, above, below)
  else closed(ctx, flip(below), flip(above))
  ctx.fillStyle = skin
  ctx.fill()
  ctx.stroke()

  for (const hand of [1, -1]) {
    // Pale lip with one small fang
    const lip = place(hand * 2.05)
    if (lip.near > 0) {
      const show = Math.min(1, lip.near * 2.5)
      ctx.strokeStyle = css(colors.bone, 0.75 * show)
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(23, lip.up * 1.8)
      ctx.bezierCurveTo(18, lip.up * 4.4, 11, lip.up * 3.6, 3, lip.up * 6.6)
      ctx.stroke()
      ctx.fillStyle = css([255, 252, 240], show)
      ctx.beginPath()
      ctx.moveTo(19.6, lip.up * 3.2)
      ctx.quadraticCurveTo(19, lip.up * 6, 17.6, lip.up * 7)
      ctx.lineTo(17.2, lip.up * 3.6)
      ctx.fill()
    }
    const nostril = place(hand * 0.85)
    if (nostril.near > 0) {
      ctx.fillStyle = css(colors.dark, Math.min(1, nostril.near * 2) * 0.9)
      ctx.beginPath()
      ctx.ellipse(21.4, nostril.up * 4, 1.5, nostril.near, -0.4 * top, 0, Math.PI * 2)
      ctx.fill()
    }
    // Small, deep-set eye under a heavy brow. It gets narrower as it turns away.
    const eye = place(hand * 0.98)
    if (eye.near < 0.06) continue
    const at = eye.up * 5.4
    const open = eye.near * (time % 5.3 < 0.16 ? 0.12 : 1)
    const disc = (fill: string, rx: number, ry: number, dx = 0) => {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.ellipse(7 + dx, at, rx, Math.max(0.25, ry * open), 0.22 * -top, 0, Math.PI * 2)
      ctx.fill()
    }
    disc(css(colors.dark), 3.3, 2.5)
    disc(css([255, 226, 140]), 2.3, 1.7)
    disc(css([20, 10, 8]), 0.85, 1.6, 0.4)
    const halo = 4 + glow * 9
    const shine = ctx.createRadialGradient(7, at, 0, 7, at, halo)
    shine.addColorStop(0, `rgba(255,236,170,${(0.28 + glow * 0.6) * eye.near})`)
    shine.addColorStop(1, 'rgba(255,236,170,0)')
    ctx.fillStyle = shine
    ctx.fillRect(7 - halo, at - halo, halo * 2, halo * 2)
    const brow = at + top * 2 * eye.near
    lock(ctx, [12.4, brow - top * 1], [6, brow + top * 1.6], [-5, brow + top * 4.6], 2.6, css(mix(colors.second, colors.pale, 0.35)))
  }

  ear(1.05, true)
  ear(-1.05, true)
  antler(0.5, true)
  antler(-0.5, true)
  whisker(1.7, true)
  whisker(-1.7, true)
  ctx.restore()
}

function drawMotes(ctx: Draw, dragon: Dragon, colors: DragonColors, scene?: SceneId) {
  const tones = [colors.main, colors.second, colors.pale]
  for (const m of dragon.motes) {
    const left = 1 - m.age / m.life
    const color = tones[m.tone]
    if (scene === 'sakura') { // Tiny petals
      ctx.fillStyle = css(color, left)
      ctx.beginPath()
      ctx.ellipse(m.x, m.y, m.size * 1.7, m.size * (0.4 + Math.abs(Math.cos(m.turn + m.age * 4)) * 0.6), m.turn + m.age * 2, 0, Math.PI * 2)
      ctx.fill()
      continue
    }
    ctx.fillStyle = css(color, left * 0.22)
    ctx.beginPath()
    ctx.arc(m.x, m.y, m.size * 2.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = css(color, Math.min(1, left * 1.5))
    ctx.beginPath()
    if (scene === 'ice') { // Tiny crystals
      ctx.moveTo(m.x, m.y - m.size * 1.7)
      ctx.lineTo(m.x + m.size, m.y)
      ctx.lineTo(m.x, m.y + m.size * 1.7)
      ctx.lineTo(m.x - m.size, m.y)
    } else ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2)
    ctx.fill()
  }
}

export function drawDragon(ctx: Draw, dragon: Dragon, colors: DragonColors, scene?: SceneId) {
  const bones = spine(dragon)
  const tones = bones.map((_, i) => mix(colors.main, colors.second, Math.pow(i / bones.length, 1.4) * 0.75))
  const [shoulder, chest, hips] = [14, 17, 41]
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  // Soft light around him
  for (const [wide, alpha] of [[38, 0.02], [30, 0.025], [23, 0.035]] as const) {
    ctx.strokeStyle = css(colors.main, alpha)
    ctx.lineWidth = wide
    ctx.beginPath()
    bones.forEach((b, i) => ctx[i ? 'lineTo' : 'moveTo'](b.x, b.y))
    ctx.stroke()
  }
  drawMotes(ctx, dragon, colors, scene)
  const limbs = (front: boolean) => {
    for (const side of [1, -1] as const) {
      drawLeg(ctx, bones[hips], colors, tones[hips], dragon.beat, true, side, front)
      drawLeg(ctx, bones[chest], colors, tones[chest], dragon.beat, false, side, front)
      drawWing(ctx, bones[shoulder], colors, dragon.beat, side, front)
    }
  }
  limbs(false)
  drawTailHair(ctx, bones, colors, dragon.time)
  drawBody(ctx, bones, tones, colors)
  limbs(true)
  drawHead(ctx, dragon, bones, colors)
}
