// Ice scene: a frozen lake below moonlit mountains, with light snow. The land is drawn once by a slow
// shader and kept; the sky behind it and the blowing snow in front of it move.
import { iceAirShader, iceLandShader, iceSkyShader } from '../shaders/ice'
import { createShaderLayer } from '../shaders/layer'
import { createStars } from './stars'
import { DEFAULT_PALETTE, makeCanvas, mulberry32, pointerImpulse, type Rand, type Scene } from './util'

const SPRITE = 64
const DRIFT_MAX_PX = 26
const DRIFT_GROW_PX_PER_S = 0.4

// Layers: far = small, slow, blurred; mid = crisp dots; near = big, fast, soft glow.
interface Layer { share: number; size: [number, number]; speed: [number, number]; alpha: number; sway: number; kind: 'soft' | 'dot' | 'glow' }
const LAYERS: Layer[] = [
  { share: 0.5, size: [1, 2.2], speed: [22, 40], alpha: 0.5, sway: 8, kind: 'soft' },
  { share: 0.34, size: [2, 3.6], speed: [45, 80], alpha: 0.75, sway: 14, kind: 'dot' },
  { share: 0.14, size: [3.6, 6], speed: [95, 150], alpha: 0.9, sway: 22, kind: 'glow' },
  { share: 0.02, size: [10, 20], speed: [190, 270], alpha: 0.3, sway: 30, kind: 'glow' },
]

interface Flake { layer: Layer; x: number; y: number; size: number; speed: number; depth: number; phase: number; freq: number; sway: number; rot: number; spin: number; alpha: number; dx: number; dy: number }

export function createIceScene(): Scene {
  let w = 0
  let h = 0
  let palette = DEFAULT_PALETTE
  let t = 0
  let flakes: Flake[] = []
  const sky = createShaderLayer(iceSkyShader)
  const land = createShaderLayer(iceLandShader)
  const air = createShaderLayer(iceAirShader)
  const works = () => sky.works && land.works
  let stars: ReturnType<typeof createStars> | null = null

  function drawView(ctx: CanvasRenderingContext2D, time: number, still = false) {
    if (!works()) return
    sky.draw(ctx, time, { still })
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, w, h * 0.5) // The stars end above the peaks.
    ctx.clip()
    stars?.(ctx, time)
    ctx.restore()
    ctx.globalAlpha = 1
    land.draw(ctx, 0, { still })
    if (air.works) air.draw(ctx, time, { still })
  }
  let sprites: { soft: HTMLCanvasElement | null; dot: HTMLCanvasElement | null } | null = null
  let wind = 0

  function sprite(draw: (g: CanvasRenderingContext2D) => void) {
    const canvas = makeCanvas(SPRITE, SPRITE)
    if (!canvas) return null
    const g = canvas.getContext('2d')!
    draw(g)
    return canvas
  }
  function buildSprites() {
    const half = SPRITE / 2
    const radial = (g: CanvasRenderingContext2D, stops: Array<[number, string]>) => {
      const grad = g.createRadialGradient(half, half, 0, half, half, half)
      stops.forEach(([o, c]) => grad.addColorStop(o, c))
      g.fillStyle = grad
      g.fillRect(0, 0, SPRITE, SPRITE)
    }
    return {
      soft: sprite((g) =>
        radial(g, [[0, 'rgba(255,255,255,0.9)'], [0.35, 'rgba(225,244,255,0.45)'], [1, 'rgba(186,230,253,0)']]),
      ),
      dot: sprite((g) =>
        radial(g, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.95)'], [0.6, 'rgba(235,248,255,0.3)'], [1, 'rgba(235,248,255,0)']]),
      ),
    }
  }

  const pickLayer = (rand: Rand) => {
    let r = rand()
    for (const l of LAYERS) {
      if (r < l.share) return l
      r -= l.share
    }
    return LAYERS[0]
  }

  const make = (rand: Rand, y: number): Flake => {
    const layer = pickLayer(rand)
    const k = rand()
    const size = layer.size[0] + k * (layer.size[1] - layer.size[0])
    return {
      layer,
      x: rand() * w,
      y,
      size,
      speed: (layer.speed[0] + rand() * (layer.speed[1] - layer.speed[0])),
      depth: layer === LAYERS[0] ? 0.2 : layer === LAYERS[1] ? 0.55 : 1,
      phase: rand() * Math.PI * 2,
      freq: 0.35 + rand() * 0.9,
      sway: layer.sway * (0.6 + rand() * 0.8),
      rot: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 0.3,
      alpha: layer.alpha * (0.7 + rand() * 0.3),
      dx: 0,
      dy: 0,
    }
  }
  // Respawn above the viewport, so snow keeps arriving from the top.
  const spawnY = (rand: Rand, f: Flake) => -f.size * 2 - rand() * 80

  const position = (f: Flake, time: number): [number, number] => [f.x + Math.sin(time * f.freq + f.phase) * f.sway + f.dx, f.y + f.dy]

  function drawFlake(ctx: CanvasRenderingContext2D, f: Flake, x: number, y: number) {
    ctx.globalAlpha = f.alpha
    const kind = f.layer.kind
    if (sprites?.soft && sprites?.dot) {
      const img = kind === 'dot' ? sprites.dot : sprites.soft
      const s = f.size * (kind === 'soft' ? 3.4 : kind === 'glow' ? 3 : 1.8)
      ctx.drawImage(img, x - s / 2, y - s / 2, s, s)
    } else {
      ctx.fillStyle = palette.c1
      ctx.beginPath()
      ctx.arc(x, y, f.size / 2 + 0.3, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Thin snow drift along the bottom edge; it grows slowly to DRIFT_MAX_PX.
  function drawDrift(ctx: CanvasRenderingContext2D, height: number, time: number) {
    if (height < 1) return
    ctx.globalAlpha = 0.85
    const grad = ctx.createLinearGradient(0, h - height - 6, 0, h)
    grad.addColorStop(0, 'rgba(235,248,255,0)')
    grad.addColorStop(0.4, 'rgba(235,248,255,0.55)')
    grad.addColorStop(1, 'rgba(255,255,255,0.95)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(0, h)
    const step = 24
    for (let x = 0; x <= w + step; x += step) {
      const bump = Math.sin(x * 0.013 + 1) * 0.35 + Math.sin(x * 0.041 + time * 0.1) * 0.15 + 0.5
      ctx.lineTo(x, h - height * (0.45 + bump * 0.7))
    }
    ctx.lineTo(w + step, h)
    ctx.closePath()
    ctx.fill()
  }

  return {
    init(width, height, count, pal) {
      w = width
      h = height
      palette = pal
      sprites = buildSprites()
      flakes = []
      for (let i = 0; i < count; i++) flakes.push(make(Math.random, Math.random() * h))
      sky.resize(w, h, pal, { pixels: 480_000, fps: 4 })
      land.resize(w, h, pal, { pixels: 1_100_000, fps: 0 })
      air.resize(w, h, pal, { pixels: 130_000, fps: 14 })
      stars = createStars(w, h, 5, 0.8)
    },
    setCount(n) {
      while (flakes.length < n) {
        const f = make(Math.random, 0)
        f.y = spawnY(Math.random, f)
        flakes.push(f)
      }
      if (flakes.length > n) flakes.length = n
    },
    step(dtMs, pointer) {
      const dt = dtMs / 1000
      t += dt
      // Slowly changing gust shared by every flake; nearer flakes feel it more.
      wind = Math.sin(t * 0.21) * 22 + Math.sin(t * 0.07 + 1) * 12 + 8
      for (const f of flakes) {
        f.y += f.speed * dt
        f.x += wind * (0.25 + f.depth * 0.9) * dt
        f.rot += f.spin * dt
        f.dx *= 0.92
        f.dy *= 0.92
        if (pointer) {
          const [x, y] = position(f, t)
          const imp = pointerImpulse(pointer, x, y, 120, 4, 1)
          if (imp) {
            f.dx += imp[0]
            f.dy += imp[1]
          }
        }
        if (f.x > w + 30) f.x = -30
        else if (f.x < -30) f.x = w + 30
        if (f.y > h + f.size * 2) {
          f.y = spawnY(Math.random, f)
          f.x = Math.random() * w
          f.dx = 0
          f.dy = 0
        }
      }
    },
    draw(ctx) {
      ctx.clearRect(0, 0, w, h)
      drawView(ctx, t)
      for (const f of flakes) {
        const [x, y] = position(f, t)
        drawFlake(ctx, f, x, y)
      }
      if (!works()) drawDrift(ctx, Math.min(DRIFT_MAX_PX, 4 + t * DRIFT_GROW_PX_PER_S), t)
      ctx.globalAlpha = 1
    },
    drawStatic(ctx) {
      ctx.clearRect(0, 0, w, h)
      drawView(ctx, 0, true)
      if (!sprites) sprites = buildSprites()
      const rand = mulberry32(11)
      const n = Math.min(200, Math.max(60, flakes.length))
      for (let i = 0; i < n; i++) {
        const f = make(rand, rand() * h)
        drawFlake(ctx, f, f.x, f.y)
      }
      if (!works()) drawDrift(ctx, 14, 0)
      ctx.globalAlpha = 1
    },
    ready: Promise.all([sky.ready, land.ready, air.ready]).then(works),
    dispose() { sky.dispose(); land.dispose(); air.dispose() },
  }
}
