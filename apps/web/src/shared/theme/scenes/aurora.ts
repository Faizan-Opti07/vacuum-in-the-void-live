// Aurora scene: northern lights over a lake, drawn by a shader. Without a graphics card: curved, sweeping curtains and a swirling ring, each made of vertical shimmering rays
// that rise and fall like a music visualiser. Drawn additively over a faint twinkling starfield.
// Plain Canvas 2D, no React.
import { auroraShader } from '../shaders/aurora'
import { createShaderLayer } from '../shaders/layer'
import { createStars } from './stars'
import { hexToRgb, makeCanvas, mulberry32, type Rgb, type Scene } from './util'

const DEFAULT_COLORS: Rgb[] = [
  [52, 245, 197],
  [34, 211, 238],
  [167, 139, 250],
  [244, 114, 182],
]
const SPRITE_H = 128
const STARS = 70
const rgba = (c: Rgb, a: number) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`
const TAU = Math.PI * 2

// Each curtain is an ellipse arc (centre, radii as fractions of the viewport, angle range) so the
// bands curve across the sky. `ring` is a full oval seen in perspective.
interface Curtain { cx: number; cy: number; rx: number; ry: number; a0: number; a1: number; len: number; pair: [number, number]; speed: number; seed: number; ring?: boolean }
const CURTAINS: Curtain[] = [
  { cx: 0.5, cy: 1.35, rx: 0.78, ry: 1.02, a0: 3.55, a1: 5.87, len: 0.34, pair: [0, 2], speed: 1, seed: 1 },
  { cx: 0.38, cy: 1.18, rx: 0.62, ry: 0.78, a0: 3.75, a1: 5.55, len: 0.28, pair: [1, 3], speed: 0.8, seed: 2 },
  { cx: 0.5, cy: 0.58, rx: 0.4, ry: 0.15, a0: 0, a1: TAU, len: 0.24, pair: [0, 1], speed: 1.2, seed: 3, ring: true },
  { cx: 0.84, cy: 0.95, rx: 0.5, ry: 0.62, a0: 3.9, a1: 5.2, len: 0.22, pair: [2, 3], speed: 0.9, seed: 4 },
]

export function createAuroraScene(): Scene {
  const view = createShaderLayer(auroraShader)
  let sky: ReturnType<typeof createStars> | null = null
  let lean: [number, number] = [0, 0]
  let w = 0
  let h = 0
  let colors = DEFAULT_COLORS
  let t = 0
  let samples = 120
  let stars: Array<{ x: number; y: number; r: number; a: number; rate: number; phase: number }> = []
  let sprites: Array<HTMLCanvasElement | null> = [] // one vertical gradient sprite per curtain

  function buildSprites() {
    return CURTAINS.map((c) => {
      const canvas = makeCanvas(2, SPRITE_H)
      if (!canvas) return null
      const g = canvas.getContext('2d')!
      const [lo, hi] = c.pair.map((i) => colors[i])
      const grad = g.createLinearGradient(0, 0, 0, SPRITE_H)
      // Top fades out, middle is the upper colour, the base is bright and tinted by the lower colour.
      grad.addColorStop(0, rgba(hi, 0))
      grad.addColorStop(0.45, rgba(hi, 0.35))
      grad.addColorStop(0.85, rgba(lo, 0.85))
      grad.addColorStop(1, rgba(lo, 1))
      g.fillStyle = grad
      g.fillRect(0, 0, 2, SPRITE_H)
      return canvas
    })
  }

  // Point on the curtain's arc at parameter u in [0, 1], with slow undulation so it keeps flowing.
  function arcPoint(c: Curtain, u: number, time: number): [number, number] {
    const a = c.a0 + (c.a1 - c.a0) * u
    const flow = Math.sin(a * 3 + time * 0.35 * c.speed + c.seed) * 0.035 + Math.sin(a * 7 - time * 0.22 + c.seed * 2) * 0.015
    const rx = c.rx * w * (1 + flow)
    const ry = c.ry * h * (1 + flow * 0.8)
    return [c.cx * w + Math.cos(a) * rx, c.cy * h + Math.sin(a) * ry]
  }

  // Ray height factor 0..1: sums of travelling sines, smooth like a spectrum analyser.
  function amplitude(c: Curtain, u: number, time: number) {
    const s = c.seed
    const v =
      0.5 +
      0.28 * Math.sin(u * 26 + time * 2.1 * c.speed + s) +
      0.16 * Math.sin(u * 61 - time * 3.3 + s * 3) +
      0.2 * Math.sin(u * 5 - time * 0.7 * c.speed + s * 5)
    return Math.min(1, Math.max(0.05, v))
  }

  function drawCurtain(ctx: CanvasRenderingContext2D, c: Curtain, index: number, time: number) {
    const sprite = sprites[index]
    const n = samples
    const [lo] = c.pair.map((i) => colors[i])
    let prev = arcPoint(c, 0, time)
    let arcLen = 0
    const pts: Array<[number, number]> = []
    for (let i = 0; i <= n; i++) {
      const p = arcPoint(c, i / n, time)
      arcLen += Math.hypot(p[0] - prev[0], p[1] - prev[1])
      prev = p
      pts[i] = p
    }
    const rayW = Math.max(2, (arcLen / n) * 1.5)
    // Ground glow along the base of the curtain.
    ctx.globalAlpha = 0.5
    ctx.strokeStyle = rgba(lo, 0.35)
    ctx.lineWidth = 3
    ctx.beginPath()
    for (let i = 0; i <= n; i++) (i === 0 ? ctx.moveTo(pts[i][0], pts[i][1]) : ctx.lineTo(pts[i][0], pts[i][1]))
    ctx.stroke()
    for (let i = 0; i <= n; i++) {
      const u = i / n
      const amp = amplitude(c, u, time)
      // Fade the ends of an open arc so the curtain does not stop abruptly.
      const edge = c.ring ? 1 : Math.min(1, Math.min(u, 1 - u) * 6)
      const len = h * c.len * (0.25 + amp * 1.1)
      const [x, y] = pts[i]
      ctx.globalAlpha = (0.1 + 0.4 * amp) * edge
      if (sprite) ctx.drawImage(sprite, 0, 0, 2, SPRITE_H, x - rayW / 2, y - len, rayW, len)
      else {
        ctx.fillStyle = rgba(lo, 0.5)
        ctx.fillRect(x - rayW / 2, y - len * 0.4, rayW, len * 0.4)
      }
    }
  }

  function drawStars(ctx: CanvasRenderingContext2D, time: number) {
    ctx.fillStyle = '#ffffff'
    for (const s of stars) {
      ctx.globalAlpha = Math.max(0, 0.25 + 0.55 * Math.sin(time * s.rate + s.phase)) * s.a
      ctx.beginPath()
      ctx.arc(s.x, s.y, s.r, 0, TAU)
      ctx.fill()
    }
  }

  // Faint reflection of the aurora on the ground near the bottom edge.
  function drawReflection(ctx: CanvasRenderingContext2D, time: number) {
    const k = 0.5 + 0.5 * Math.sin(time * 0.6)
    const grad = ctx.createLinearGradient(0, h * 0.82, 0, h)
    grad.addColorStop(0, rgba(colors[0], 0))
    grad.addColorStop(1, rgba(colors[0], 0.05 + 0.05 * k))
    ctx.globalAlpha = 1
    ctx.fillStyle = grad
    ctx.fillRect(0, h * 0.82, w, h * 0.18)
  }

  function render(ctx: CanvasRenderingContext2D, time: number, still = false) {
    ctx.clearRect(0, 0, w, h)
    if (view.works) {
      sky?.(ctx, time)
      view.draw(ctx, time + 30, { lean, still })
      return
    }
    ctx.globalCompositeOperation = 'source-over'
    drawStars(ctx, time)
    ctx.globalCompositeOperation = 'lighter'
    CURTAINS.forEach((c, i) => drawCurtain(ctx, c, i, time))
    drawReflection(ctx, time)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }

  const sampleCount = (count: number) => Math.max(40, Math.min(240, Math.round(count * 1.4)))

  return {
    init(width, height, count, pal) {
      w = width
      h = height
      colors = [pal.c1, pal.c2, pal.c3, pal.c4].map((v, i) => hexToRgb(v, DEFAULT_COLORS[i]))
      samples = sampleCount(count)
      sprites = buildSprites()
      sky = createStars(w, h, 7)
      view.resize(w, h, pal, { pixels: 260_000, fps: 20 })
      const rand = mulberry32(7)
      stars = []
      for (let i = 0; i < STARS; i++) {
        stars.push({ x: rand() * w, y: rand() * h * 0.75, r: 0.4 + rand() * 1.1, a: 0.4 + rand() * 0.6, rate: 0.5 + rand() * 1.5, phase: rand() * TAU })
      }
    },
    setCount(n) {
      samples = sampleCount(n)
    },
    step(dtMs, pointer) {
      t += dtMs / 1000
      lean = [lean[0] + ((pointer ? (pointer.x / w) * 2 - 1 : 0) - lean[0]) * 0.03, 0]
    },
    draw(ctx) {
      render(ctx, t)
    },
    drawStatic(ctx) {
      if (!sprites.length) sprites = buildSprites()
      render(ctx, 3, true)
    },
    ready: view.ready,
    dispose() { view.dispose() },
  }
}
