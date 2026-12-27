// Black Hole scene: a shader bends light around the hole, over a starfield whose stars fall in.
// Without a graphics card it is painted by hand: a pure black event horizon with a thin photon ring,
// a tilted accretion disk with Doppler beaming, the far side of the disk lensed over the top and
// bottom of the hole, a soft bloom, orbiting matter streaks, and background stars that are bent,
// streaked and dimmed around the hole with slight parallax.
import { blackHoleShader } from '../shaders/blackHole'
import { createShaderLayer } from '../shaders/layer'
import { createStars } from './stars'
import { DEFAULT_PALETTE, hexToRgb, makeCanvas, mulberry32, pointerImpulse, type Rand, type Rgb, type Scene } from './util'

const CORE_RATIO = 0.11 // core radius = 0.11 x min(w, h)
const RESPAWN_RATIO = 0.2 // stars closer than 0.2 x min(w, h) respawn at the edge
const RING_PERIOD_S = 3
const K_ANGULAR = 0.06 // omega = K / rn^1.5 (rad/s, rn = r / min(w, h))
const C_RADIAL = 0.012 // v = C / sqrt(rn) (min-units per second)
const TILT = 0.28 // vertical squash of the disk ellipse
const DISK_IN = 1.45 // inner / outer disk radius in core radii
const DISK_OUT = 3.9
const LENS_OUT = 2.5

const rgba = (c: Rgb, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`

interface Star { r: number; a: number; size: number; alpha: number; z: number; dx: number; dy: number }

export function createBlackHoleScene(): Scene {
  const view = createShaderLayer(blackHoleShader)
  let sky: ReturnType<typeof createStars> | null = null
  let w = 0
  let h = 0
  let cx = 0
  let cy = 0
  let unit = 0
  let core = 0
  let palette = DEFAULT_PALETTE
  let t = 0
  let stars: Star[] = []
  let matter: Array<{ a: number; r: number; hot: number }> = []
  let diskSprite: HTMLCanvasElement | null = null
  let lensSprite: HTMLCanvasElement | null = null
  let bloomSprite: HTMLCanvasElement | null = null
  let far: HTMLCanvasElement | null = null
  let parX = 0
  let parY = 0
  let tx = 0
  let ty = 0

  const edgeStar = (rand: Rand = Math.random) => {
    // A random point on the viewport border, expressed in polar coordinates around the core.
    const side = Math.floor(rand() * 4)
    const x = side === 0 ? 0 : side === 1 ? w : rand() * w
    const y = side === 2 ? 0 : side === 3 ? h : rand() * h
    return makeStar(Math.max(1, Math.hypot(x - cx, y - cy)), Math.atan2(y - cy, x - cx), rand)
  }
  const makeStar = (r: number, a: number, rand: Rand = Math.random): Star => ({
    r,
    a,
    size: 1 + rand() * 1.6,
    alpha: 0.5 + rand() * 0.5,
    z: 0.6 + rand(), // parallax depth
    dx: 0,
    dy: 0,
  })
  const randomStar = (rand: Rand = Math.random) => {
    const rMax = Math.hypot(w, h) / 2
    const r = RESPAWN_RATIO * unit + rand() * Math.max(1, rMax - RESPAWN_RATIO * unit)
    return makeStar(r, rand() * Math.PI * 2, rand)
  }
  const makeMatter = (rand: Rand = Math.random) => {
    const k = Math.pow(rand(), 0.8)
    return { a: rand() * Math.PI * 2, r: core * (DISK_IN + 0.1 + k * (DISK_OUT - DISK_IN - 0.3)), hot: rand() }
  }
  // Keplerian: angular speed grows towards the centre.
  const omegaOf = (r: number) => 2.2 * Math.pow(core / r, 1.5)

  /** Doppler overlay: approaching (left) side hot and bright, receding (right) side dim and red. */
  function beam(g: CanvasRenderingContext2D, half: number) {
    g.globalCompositeOperation = 'source-atop'
    const grad = g.createLinearGradient(-half, 0, half, 0)
    grad.addColorStop(0, 'rgba(255,244,224,0.55)')
    grad.addColorStop(0.45, 'rgba(255,200,140,0)')
    grad.addColorStop(0.55, 'rgba(60,4,0,0.1)')
    grad.addColorStop(1, 'rgba(40,0,0,0.72)')
    g.fillStyle = grad
    g.fillRect(-half, -half, half * 2, half * 2)
    g.globalCompositeOperation = 'source-over'
  }

  function buildSprites() {
    const hot = hexToRgb(palette.c3, [255, 241, 214])
    const mid = hexToRgb(palette.c1, [255, 179, 92])
    const deep = hexToRgb(palette.c2, [255, 94, 126])

    // Tilted disk (ellipse annulus), Doppler shaded.
    const R = Math.max(8, core * DISK_OUT)
    diskSprite = makeCanvas(R * 2, R * 2)
    if (diskSprite) {
      const g = diskSprite.getContext('2d')!
      g.translate(R, R)
      g.save()
      g.scale(1, TILT)
      const inner = (core * DISK_IN) / R
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, R)
      grad.addColorStop(0, rgba(hot, 0))
      grad.addColorStop(Math.max(0, inner - 0.01), rgba(hot, 0))
      grad.addColorStop(inner, rgba(hot, 1))
      grad.addColorStop(inner + 0.12, rgba(mid, 0.95))
      grad.addColorStop(inner + 0.4, rgba(deep, 0.6))
      grad.addColorStop(1, rgba(deep, 0))
      g.fillStyle = grad
      g.beginPath()
      g.arc(0, 0, R, 0, Math.PI * 2)
      g.fill()
      g.restore()
      beam(g, R)
    }

    // Lensed far side of the disk: a bright arc over the top, a thinner dim one under the bottom.
    const L = Math.max(8, core * LENS_OUT)
    lensSprite = makeCanvas(L * 2, L * 2)
    if (lensSprite) {
      const g = lensSprite.getContext('2d')!
      g.translate(L, L)
      const inner = (core * 1.02) / L
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, L)
      grad.addColorStop(0, rgba(hot, 0))
      grad.addColorStop(inner, rgba(hot, 0))
      grad.addColorStop(inner + 0.02, rgba(hot, 1))
      grad.addColorStop(inner + 0.16, rgba(mid, 0.8))
      grad.addColorStop(inner + 0.42, rgba(deep, 0.35))
      grad.addColorStop(1, rgba(deep, 0))
      g.fillStyle = grad
      g.beginPath()
      g.arc(0, 0, L, 0, Math.PI * 2)
      g.fill()
      // Strong at the top, weak at the bottom, faint at the sides where the real disk takes over.
      g.globalCompositeOperation = 'destination-in'
      const mask = g.createLinearGradient(0, -L, 0, L)
      mask.addColorStop(0, 'rgba(0,0,0,1)')
      mask.addColorStop(0.38, 'rgba(0,0,0,0.75)')
      mask.addColorStop(0.5, 'rgba(0,0,0,0.12)')
      mask.addColorStop(0.62, 'rgba(0,0,0,0.3)')
      mask.addColorStop(1, 'rgba(0,0,0,0.5)')
      g.fillStyle = mask
      g.fillRect(-L, -L, L * 2, L * 2)
      g.globalCompositeOperation = 'source-over'
      beam(g, L)
    }

    // Bloom.
    const B = Math.max(8, core * 7)
    bloomSprite = makeCanvas(B * 2, B * 2)
    if (bloomSprite) {
      const g = bloomSprite.getContext('2d')!
      const grad = g.createRadialGradient(B, B, core * 0.9, B, B, B)
      grad.addColorStop(0, rgba(mid, 0.4))
      grad.addColorStop(0.25, rgba(mid, 0.14))
      grad.addColorStop(0.6, rgba(deep, 0.04))
      grad.addColorStop(1, rgba(deep, 0))
      g.fillStyle = grad
      g.fillRect(0, 0, B * 2, B * 2)
    }
  }

  function buildFar() {
    const canvas = makeCanvas(w, h)
    if (!canvas) return null
    const g = canvas.getContext('2d')!
    const rand = mulberry32(241941)
    const n = Math.min(260, Math.round((w * h) / 9000))
    for (let i = 0; i < n; i++) {
      g.globalAlpha = 0.2 + rand() * 0.5
      g.fillStyle = palette.c4
      g.fillRect(rand() * w, rand() * h, 1, 1)
    }
    return canvas
  }

  function drawMatter(ctx: CanvasRenderingContext2D, front: boolean) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(1, unit * 0.003)
    const hot = hexToRgb(palette.c3, [255, 241, 214])
    const deep = hexToRgb(palette.c1, [255, 179, 92])
    for (const m of matter) {
      const isFront = Math.sin(m.a) > 0
      if (isFront !== front) continue
      const trail = omegaOf(m.r) * 0.18
      const x1 = Math.cos(m.a) * m.r
      const y1 = Math.sin(m.a) * m.r * TILT
      const x0 = Math.cos(m.a - trail) * m.r
      const y0 = Math.sin(m.a - trail) * m.r * TILT
      // Doppler beaming: the left (approaching) side is brighter and whiter.
      const beamK = 0.5 - 0.5 * Math.cos(m.a)
      const k = 0.2 + 0.8 * (1 - beamK)
      ctx.globalAlpha = Math.min(1, k * (0.45 + 0.55 * m.hot))
      ctx.strokeStyle = rgba(beamK < 0.5 ? hot : deep, 1)
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.stroke()
    }
    ctx.restore()
  }

  function drawBase(ctx: CanvasRenderingContext2D, ringBrightness: number, withMatter: boolean) {
    if (far) ctx.drawImage(far, 0, 0)
    ctx.save()
    ctx.translate(cx, cy)
    // Bloom behind everything.
    if (bloomSprite) {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.drawImage(bloomSprite, -bloomSprite.width / 2, -bloomSprite.height / 2)
      ctx.restore()
    }
    // Back of the disk, then the lensed far side bent over the top and bottom.
    if (diskSprite) ctx.drawImage(diskSprite, -diskSprite.width / 2, -diskSprite.height / 2)
    if (withMatter) drawMatter(ctx, false)
    if (lensSprite) {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.drawImage(lensSprite, -lensSprite.width / 2, -lensSprite.height / 2)
      ctx.restore()
    }
    // Event horizon: pure black.
    ctx.fillStyle = '#000'
    ctx.beginPath()
    ctx.arc(0, 0, core, 0, Math.PI * 2)
    ctx.fill()
    // Near side of the disk crosses in front of the hole (lower half of the ellipse).
    if (diskSprite) {
      const hh = diskSprite.height / 2
      ctx.drawImage(diskSprite, 0, hh, diskSprite.width, hh * 0.5, -diskSprite.width / 2, 0, diskSprite.width, hh * 0.5)
    }
    if (withMatter) drawMatter(ctx, true)
    // Photon ring.
    ctx.save()
    ctx.globalAlpha = ringBrightness
    ctx.shadowColor = palette.c1
    ctx.shadowBlur = Math.max(4, unit * 0.025)
    ctx.strokeStyle = palette.c3
    ctx.lineWidth = Math.max(1, unit * 0.0035)
    ctx.beginPath()
    ctx.arc(0, 0, core * 1.035, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    ctx.restore()
  }

  /** Apparent position of a star after light bending; also returns how strongly it is warped. */
  function project(s: Star) {
    const lensR = core * 1.6
    const bend = (lensR * lensR) / s.r
    const rApp = s.r + bend
    const ox = (parX * (s.z - 1) * 14) | 0
    const oy = (parY * (s.z - 1) * 14) | 0
    return {
      x: cx + Math.cos(s.a) * rApp + s.dx + ox,
      y: cy + Math.sin(s.a) * rApp + s.dy + oy,
      rApp,
      warp: Math.min(1, bend / core),
    }
  }

  return {
    init(width, height, count, pal) {
      w = width
      h = height
      cx = w / 2
      cy = h / 2
      unit = Math.min(w, h)
      core = unit * CORE_RATIO
      palette = pal
      if (view.works) {
        view.resize(w, h, pal, { pixels: 330_000, fps: 24, spot: { x: cx, y: cy, r: core } })
        sky = createStars(w, h, 24, 0.7)
      } else {
        buildSprites()
        far = buildFar()
      }
      stars = []
      for (let i = 0; i < count; i++) stars.push(randomStar())
      matter = []
      const m = Math.min(220, Math.round(count * 0.6) + 40)
      for (let i = 0; i < m; i++) matter.push(makeMatter())
    },
    setCount(n) {
      while (stars.length < n) stars.push(edgeStar())
      if (stars.length > n) stars.length = n
      const m = Math.min(220, Math.round(n * 0.6) + 40)
      while (matter.length < m) matter.push(makeMatter())
      if (matter.length > m) matter.length = m
    },
    step(dtMs, pointer) {
      const dt = dtMs / 1000
      t += dt
      // Parallax follows the pointer, or a slow drift when there is none.
      tx = pointer ? ((pointer.x - cx) / Math.max(1, w)) * 2 : Math.sin(t * 0.13) * 0.6
      ty = pointer ? ((pointer.y - cy) / Math.max(1, h)) * 2 : Math.cos(t * 0.1) * 0.4
      parX += (tx - parX) * Math.min(1, dt * 2)
      parY += (ty - parY) * Math.min(1, dt * 2)
      for (const m of matter) m.a += omegaOf(m.r) * dt
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i]
        const rn = Math.max(0.05, s.r / unit)
        s.a += (K_ANGULAR / Math.pow(rn, 1.5)) * dt
        s.r -= (C_RADIAL / Math.sqrt(rn)) * unit * dt * (1 + 2 / (1 + rn * 4))
        s.dx *= 0.94
        s.dy *= 0.94
        if (pointer) {
          const x = cx + Math.cos(s.a) * s.r + s.dx
          const y = cy + Math.sin(s.a) * s.r + s.dy
          const imp = pointerImpulse(pointer, x, y, 120, 3, -1)
          if (imp) {
            s.dx += imp[0]
            s.dy += imp[1]
          }
        }
        if (s.r < RESPAWN_RATIO * unit) stars[i] = edgeStar()
      }
    },
    draw(ctx) {
      ctx.clearRect(0, 0, w, h)
      const ring = 0.8 + 0.2 * Math.sin((2 * Math.PI * t) / RING_PERIOD_S)
      sky?.(ctx, t)
      // Falling stars first (behind the hole), additive.
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.strokeStyle = palette.c4
      ctx.fillStyle = palette.c4
      const warpR = core * 6
      const fadeFrom = RESPAWN_RATIO * unit
      for (const s of stars) {
        const p = project(s)
        // Dim towards the horizon.
        const dim = Math.min(1, Math.max(0.15, (s.r - fadeFrom) / Math.max(1, warpR - fadeFrom)))
        ctx.globalAlpha = s.alpha * (s.r < warpR ? 0.25 + 0.75 * dim : 1)
        if (s.r < warpR) {
          // Curved streak along the orbit; longer the closer it is.
          const len = Math.min(0.7, (unit * 0.06) / s.r + p.warp * 0.15)
          ctx.lineWidth = s.size * (1 - 0.4 * p.warp)
          ctx.beginPath()
          ctx.arc(cx + s.dx, cy + s.dy, p.rApp, s.a - len, s.a)
          ctx.stroke()
        } else {
          const len = 1 + (K_ANGULAR / Math.pow(s.r / unit, 1.5)) * 6
          ctx.fillRect(p.x, p.y, s.size + len * 0.2, s.size)
        }
      }
      ctx.restore()
      if (view.works) view.draw(ctx, t, { lean: [parX, parY] })
      else drawBase(ctx, Math.min(1, ring), true)
    },
    drawStatic(ctx) {
      ctx.clearRect(0, 0, w, h)
      sky?.(ctx, 0)
      const rand = mulberry32(7)
      ctx.save()
      ctx.fillStyle = palette.c4
      for (let i = 0; i < Math.min(120, stars.length || 120); i++) {
        const s = randomStar(rand)
        ctx.globalAlpha = s.alpha
        ctx.fillRect(cx + Math.cos(s.a) * s.r, cy + Math.sin(s.a) * s.r, s.size, s.size)
      }
      ctx.restore()
      if (view.works) view.draw(ctx, 4, { still: true })
      else drawBase(ctx, 0.9, false)
    },
    ready: view.ready,
    dispose() { view.dispose() },
  }
}
