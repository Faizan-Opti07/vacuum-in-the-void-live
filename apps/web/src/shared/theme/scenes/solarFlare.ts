// Solar Flare scene: a boiling sun drawn by a shader, with drifting embers.
// Without a graphics card: a glowing sun with rotating plasma rays near the top-right corner, prominence
// loops that erupt and fall back, occasional flare bursts and drifting embers. Plain Canvas 2D.
// Brightness changes are slow (every ramp takes more than 0.3 s), so nothing flashes more than 3 times a second.
import { createShaderLayer } from '../shaders/layer'
import { solarFlareShader } from '../shaders/solarFlare'
import { hexToRgb, makeCanvas, mulberry32, type Rand, type Rgb, type Scene } from './util'

const TAU = Math.PI * 2
const DEFAULT_COLORS: Rgb[] = [
  [255, 209, 102],
  [255, 138, 61],
  [230, 57, 70],
  [255, 241, 194],
]
const RAYS = 28
const LOOPS = 4
const SPRITE = 48
const FLARE_MIN_S = 9
const FLARE_MAX_S = 16
const FLARE_RISE_S = 1.4
const FLARE_FALL_S = 3.4
const rgba = (c: Rgb, a: number) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`

interface Ray { a: number; len: number; width: number; spin: number; freq: number; phase: number; tint: number }
interface Loop { angle: number; span: number; height: number; life: number; duration: number; width: number }
interface Ember { x: number; y: number; size: number; vy: number; vx: number; phase: number; freq: number; sway: number; flicker: number; tint: number; life: number }

export function createSolarFlareScene(): Scene {
  const view = createShaderLayer(solarFlareShader)
  let w = 0
  let h = 0
  let colors = DEFAULT_COLORS
  let t = 0
  let sun = { x: 0, y: 0, r: 40 }
  let rays: Ray[] = []
  let loops: Loop[] = []
  let embers: Ember[] = []
  let glow: HTMLCanvasElement | null = null
  let flare = { age: 99, next: 6, ring: 0 }

  function buildGlow() {
    const canvas = makeCanvas(SPRITE, SPRITE)
    if (!canvas) return null
    const g = canvas.getContext('2d')!
    const grad = g.createRadialGradient(SPRITE / 2, SPRITE / 2, 0, SPRITE / 2, SPRITE / 2, SPRITE / 2)
    grad.addColorStop(0, rgba(colors[0], 1))
    grad.addColorStop(0.3, rgba(colors[1], 0.5))
    grad.addColorStop(1, rgba(colors[1], 0))
    g.fillStyle = grad
    g.fillRect(0, 0, SPRITE, SPRITE)
    return canvas
  }

  const makeEmber = (rand: Rand, y: number): Ember => ({
    x: rand() * w,
    y,
    size: 0.8 + rand() * 1.8,
    vy: -(10 + rand() * 40),
    vx: 4 + rand() * 14,
    phase: rand() * TAU,
    freq: 0.4 + rand() * 1.2,
    sway: 6 + rand() * 18,
    flicker: 0.5 + rand() * 1.2, // Hz, always below 3 flashes per second
    tint: Math.floor(rand() * 3),
    life: 0.5 + rand() * 0.5,
  })

  const makeLoop = (rand: Rand, delay: number): Loop => ({
    angle: Math.PI * (0.55 + rand() * 0.9), // facing the lower-left, into the screen
    span: 0.28 + rand() * 0.3,
    height: 0.8 + rand() * 1.1,
    life: -delay,
    duration: 6 + rand() * 4,
    width: 3 + rand() * 3,
  })

  function layout() {
    const r = Math.max(36, Math.min(w, h) * 0.1)
    sun = { x: w * 0.85, y: h * 0.13, r }
    // The detailed sun is larger; on phones it stays small, clear of the text.
    if (view.works) sun = w < 768 ? { x: w * 0.88, y: h * 0.14, r } : { x: w * 0.85, y: h * 0.24, r: r * 1.45 }
  }

  // Smooth 0..1 flare intensity: slow rise then slower fall.
  function flareLevel() {
    if (flare.age < FLARE_RISE_S) return Math.sin((flare.age / FLARE_RISE_S) * (Math.PI / 2)) ** 2
    const k = (flare.age - FLARE_RISE_S) / FLARE_FALL_S
    return k >= 1 ? 0 : Math.cos(k * (Math.PI / 2)) ** 2
  }

  function drawCorona(ctx: CanvasRenderingContext2D, time: number, level: number) {
    const { x, y, r } = sun
    const pulse = 1 + 0.04 * Math.sin(time * 0.9) + 0.35 * level
    const outer = r * 5.5 * pulse
    const grad = ctx.createRadialGradient(x, y, r * 0.8, x, y, outer)
    grad.addColorStop(0, rgba(colors[1], 0.55 + 0.2 * level))
    grad.addColorStop(0.25, rgba(colors[2], 0.26 + 0.14 * level))
    grad.addColorStop(1, rgba(colors[2], 0))
    ctx.globalAlpha = 1
    ctx.fillStyle = grad
    ctx.fillRect(x - outer, y - outer, outer * 2, outer * 2)
    // Plasma rays turning slowly around the sun.
    for (const ray of rays) {
      const a = ray.a + time * ray.spin
      const len = r * (1.6 + ray.len * 2.2) * (1 + 0.5 * level) * (0.85 + 0.15 * Math.sin(time * ray.freq + ray.phase))
      const half = ray.width
      ctx.globalAlpha = (0.07 + 0.08 * ray.len) * (1 + level)
      ctx.fillStyle = rgba(ray.tint ? colors[0] : colors[1], 1)
      ctx.beginPath()
      ctx.moveTo(x + Math.cos(a - half) * r * 0.9, y + Math.sin(a - half) * r * 0.9)
      ctx.lineTo(x + Math.cos(a) * (r + len), y + Math.sin(a) * (r + len))
      ctx.lineTo(x + Math.cos(a + half) * r * 0.9, y + Math.sin(a + half) * r * 0.9)
      ctx.closePath()
      ctx.fill()
    }
  }

  function drawDisc(ctx: CanvasRenderingContext2D, level: number) {
    const { x, y, r } = sun
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, rgba(colors[3], 1))
    grad.addColorStop(0.55, rgba(colors[0], 1))
    grad.addColorStop(0.9, rgba(colors[1], 1))
    grad.addColorStop(1, rgba(colors[2], 0.85))
    ctx.globalAlpha = 0.9 + 0.1 * level
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    ctx.fill()
  }

  // Prominence: a bezier arch anchored on the limb that rises, then falls back.
  function drawLoop(ctx: CanvasRenderingContext2D, lp: Loop) {
    if (lp.life < 0) return
    const k = lp.life / lp.duration
    if (k > 1) return
    const rise = Math.sin(k * Math.PI)
    const { x, y, r } = sun
    const a0 = lp.angle - lp.span / 2
    const a1 = lp.angle + lp.span / 2
    const ax = x + Math.cos(a0) * r * 0.98
    const ay = y + Math.sin(a0) * r * 0.98
    const bx = x + Math.cos(a1) * r * 0.98
    const by = y + Math.sin(a1) * r * 0.98
    const reach = r * (1 + lp.height * rise * 1.1)
    const cx = x + Math.cos(lp.angle) * reach * 1.45
    const cy = y + Math.sin(lp.angle) * reach * 1.45
    ctx.lineCap = 'round'
    const passes: Array<[number, number, Rgb]> = [
      [lp.width * 3.2 * (0.4 + rise), 0.12, colors[2]],
      [lp.width * (0.5 + rise), 0.55, colors[1]],
      [Math.max(1, lp.width * 0.35), 0.8, colors[3]],
    ]
    for (const [lineWidth, alpha, color] of passes) {
      ctx.globalAlpha = alpha * Math.min(1, rise * 2.5)
      ctx.strokeStyle = rgba(color, 1)
      ctx.lineWidth = lineWidth
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.quadraticCurveTo(cx, cy, bx, by)
      ctx.stroke()
    }
  }

  function drawEmber(ctx: CanvasRenderingContext2D, e: Ember, time: number) {
    const k = e.life
    const flick = 0.55 + 0.45 * Math.sin(time * e.freq * 2 * Math.PI * e.flicker * 0.5 + e.phase)
    const ex = e.x + Math.sin(time * e.freq + e.phase) * e.sway
    // Embers pass behind the detailed sun, not over it.
    const clear = view.works ? Math.max(0, Math.min(1, (Math.hypot(ex - sun.x, e.y - sun.y) / sun.r - 1.05) * 3)) : 1
    if (!clear) return
    const fade = Math.min(1, Math.max(0, e.y / (h * 0.25)), k) * clear
    ctx.globalAlpha = flick * fade * 0.9
    const c = colors[e.tint]
    if (glow) {
      const s = e.size * (view.works ? 4 : 7)
      ctx.drawImage(glow, ex - s / 2, e.y - s / 2, s, s)
    }
    ctx.fillStyle = rgba(colors[0], 1)
    ctx.beginPath()
    ctx.arc(ex, e.y, e.size * 0.5, 0, TAU)
    ctx.fill()
    ctx.globalAlpha *= 0.4
    ctx.fillStyle = rgba(c, 1)
    ctx.beginPath()
    ctx.arc(ex, e.y, e.size * 1.2, 0, TAU)
    ctx.fill()
  }

  function render(ctx: CanvasRenderingContext2D, time: number, level: number, still = false) {
    ctx.clearRect(0, 0, w, h)
    if (view.works) {
      ctx.globalAlpha = 1
      view.draw(ctx, time + 20, { power: level, still })
      ctx.globalCompositeOperation = 'lighter'
      for (const e of embers) drawEmber(ctx, e, time)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      return
    }
    ctx.globalCompositeOperation = 'lighter'
    drawCorona(ctx, time, level)
    for (const lp of loops) drawLoop(ctx, lp)
    if (flare.ring > 0 && flare.ring < 1) {
      ctx.globalAlpha = (1 - flare.ring) * 0.3
      ctx.strokeStyle = rgba(colors[0], 1)
      ctx.lineWidth = 2 + 10 * (1 - flare.ring)
      ctx.beginPath()
      ctx.arc(sun.x, sun.y, sun.r * (1.2 + flare.ring * 7), 0, TAU)
      ctx.stroke()
    }
    ctx.globalCompositeOperation = 'source-over'
    drawDisc(ctx, level)
    ctx.globalCompositeOperation = 'lighter'
    for (const e of embers) drawEmber(ctx, e, time)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }

  return {
    init(width, height, count, pal) {
      w = width
      h = height
      colors = [pal.c1, pal.c2, pal.c3, pal.c4].map((v, i) => hexToRgb(v, DEFAULT_COLORS[i]))
      glow = buildGlow()
      layout()
      view.resize(w, h, pal, { pixels: 420_000, fps: 20, spot: sun })
      const rand = mulberry32(5)
      rays = []
      for (let i = 0; i < RAYS; i++) {
        rays.push({
          a: (i / RAYS) * TAU + rand() * 0.1,
          len: rand(),
          width: 0.03 + rand() * 0.05,
          spin: (rand() < 0.5 ? 1 : -1) * (0.03 + rand() * 0.05),
          freq: 0.4 + rand() * 0.8,
          phase: rand() * TAU,
          tint: rand() < 0.5 ? 1 : 0,
        })
      }
      loops = []
      for (let i = 0; i < LOOPS; i++) loops.push(makeLoop(Math.random, i * 2.2))
      embers = []
      for (let i = 0; i < count; i++) embers.push(makeEmber(Math.random, Math.random() * h))
      flare = { age: 99, next: 6, ring: 0 }
    },
    setCount(n) {
      while (embers.length < n) embers.push(makeEmber(Math.random, h + 10))
      if (embers.length > n) embers.length = n
    },
    step(dtMs) {
      const dt = dtMs / 1000
      t += dt
      flare.age += dt
      flare.next -= dt
      if (flare.next <= 0) {
        flare.age = 0
        flare.ring = 0.0001
        flare.next = FLARE_MIN_S + Math.random() * (FLARE_MAX_S - FLARE_MIN_S)
        // The burst throws a few extra embers out from the sun.
        for (let i = 0; i < Math.min(12, embers.length); i++) {
          const e = embers[Math.floor(Math.random() * embers.length)]
          e.x = sun.x + (Math.random() - 0.5) * sun.r * 2
          e.y = sun.y + sun.r + Math.random() * sun.r
          e.life = 1
        }
      }
      if (flare.ring > 0) flare.ring = flare.ring + dt / 2.6 >= 1 ? 0 : flare.ring + dt / 2.6
      for (const lp of loops) {
        lp.life += dt
        if (lp.life > lp.duration) Object.assign(lp, makeLoop(Math.random, 0.5 + Math.random() * 2))
      }
      for (const e of embers) {
        e.y += e.vy * dt
        e.x += e.vx * dt
        e.life -= dt * 0.03
        if (e.y < -10 || e.x > w + 30 || e.life <= 0) Object.assign(e, makeEmber(Math.random, h + 6))
      }
    },
    draw(ctx) {
      render(ctx, t, flareLevel())
    },
    drawStatic(ctx) {
      if (!glow) glow = buildGlow()
      const saved = { loops, embers }
      const rand = mulberry32(21)
      loops = [{ ...makeLoop(rand, 0), life: 3.2 }, { ...makeLoop(rand, 0), life: 2.4 }]
      embers = []
      for (let i = 0; i < 90; i++) embers.push(makeEmber(rand, rand() * h))
      render(ctx, 2, 0, true)
      loops = saved.loops
      embers = saved.embers
    },
    ready: view.ready,
    dispose() { view.dispose() },
  }
}
