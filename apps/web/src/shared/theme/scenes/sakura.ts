// Sakura scene: dusk over a mountain lake (drawn by a shader), a cherry branch in full bloom
// in the top corner, and petals that tumble down on the wind.
import { createShaderLayer } from '../shaders/layer'
import { sakuraShader } from '../shaders/sakura'
import { DEFAULT_PALETTE, makeCanvas, mulberry32, pointerImpulse, type Rand, type Scene } from './util'

const TAU = Math.PI * 2
const SHARP = 2 // The branch is drawn once, at double size, so it stays crisp.
const TALL = 1 // Height of the branch picture compared with its width,
const ROOM = 0.2 // and free space above and to the left, so no flower is cut off.
const FLOWER = 120
const PETAL = 72

// Far petals are small and slow. The last few are so close to the eye that they are out of focus.
interface Layer { share: number; size: [number, number]; speed: [number, number]; alpha: number; blurred?: boolean }
const LAYERS: Layer[] = [
  { share: 0.5, size: [5, 8], speed: [15, 26], alpha: 0.6 },
  { share: 0.36, size: [9, 14], speed: [28, 46], alpha: 0.9 },
  { share: 0.1, size: [16, 22], speed: [52, 76], alpha: 0.95 },
  { share: 0.04, size: [42, 64], speed: [110, 150], alpha: 0.34, blurred: true },
]

interface Petal { x: number; y: number; size: number; speed: number; near: number; alpha: number; shape: number; phase: number; freq: number; sway: number; rot: number; spin: number; flip: number; flipSpeed: number; dx: number; dy: number }
type Draw = CanvasRenderingContext2D

function picture(width: number, height: number, draw: (g: Draw) => void) {
  const canvas = makeCanvas(width, height)
  const g = canvas?.getContext('2d')
  if (!canvas || !g) return null
  draw(g)
  return canvas
}

/** Outline of a petal from its base at (0, 0) up to its notched tip. No two are quite alike. */
function petalPath(g: Draw, length: number, rand: Rand) {
  const wide = length * (0.4 + rand() * 0.07)
  const lean = (rand() - 0.5) * length * 0.08
  const notch = length * (0.88 + rand() * 0.05)
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(-wide * 0.35, -length * 0.12, -wide * 1.3, -length * 0.5, -wide * 0.86, -length * 0.8)
  g.bezierCurveTo(-wide * 0.66, -length * 0.98, -wide * 0.3, -length * 1.02, lean, -notch)
  g.bezierCurveTo(wide * 0.3, -length * 1.02, wide * 0.7, -length * 0.97, wide * 0.88, -length * 0.78)
  g.bezierCurveTo(wide * 1.3, -length * 0.48, wide * 0.35, -length * 0.12, 0, 0)
  g.closePath()
}

/** A petal with a blush at the base, thin veins and one side turned from the light. */
function paintPetal(g: Draw, length: number, rand: Rand) {
  g.save()
  petalPath(g, length, rand)
  const body = g.createLinearGradient(0, 0, 0, -length)
  body.addColorStop(0, '#d9668f')
  body.addColorStop(0.16, '#eda3bd')
  body.addColorStop(0.5, '#f9d5e0')
  body.addColorStop(1, '#fdeaf0')
  g.fillStyle = body
  g.fill()
  g.clip()
  const side = g.createLinearGradient(-length * 0.5, 0, length * 0.5, -length * 0.25)
  side.addColorStop(0, 'rgba(255,255,255,.42)')
  side.addColorStop(0.5, 'rgba(255,255,255,0)')
  side.addColorStop(1, 'rgba(150,62,104,.3)')
  g.fillStyle = side
  g.fillRect(-length, -length * 1.1, length * 2, length * 1.2)
  g.strokeStyle = 'rgba(205,100,140,.2)'
  g.lineWidth = Math.max(0.4, length * 0.011)
  for (let i = -3; i <= 3; i++) {
    g.beginPath()
    g.moveTo(0, -length * 0.05)
    g.quadraticCurveTo(i * length * 0.13, -length * 0.45, i * length * 0.115, -length * 0.93)
    g.stroke()
  }
  g.restore()
}

/** One open flower: five overlapping petals, then the stamens. `tilt` 1 looks straight at you. */
function paintFlower(g: Draw, radius: number, tilt: number, rand: Rand) {
  g.save()
  g.rotate(rand() * TAU)
  g.scale(1, tilt)
  g.rotate(rand() * TAU)
  for (let i = 0; i < 5; i++) {
    g.save()
    g.rotate((i / 5) * TAU + (rand() - 0.5) * 0.16)
    const size = radius * (0.9 + rand() * 0.1)
    g.scale(1.22, 1)
    // Each petal throws a soft shadow on the one below it.
    g.shadowColor = 'rgba(110,35,75,.5)'
    g.shadowBlur = radius * 0.12
    g.fillStyle = '#f3bfd0'
    petalPath(g, size, mulberry32(i))
    g.fill()
    g.shadowBlur = 0
    paintPetal(g, size, mulberry32(i))
    g.restore()
  }
  const heart = g.createRadialGradient(0, 0, 0, 0, 0, radius * 0.3)
  heart.addColorStop(0, 'rgba(168,38,84,.9)')
  heart.addColorStop(1, 'rgba(200,70,115,0)')
  g.fillStyle = heart
  g.fillRect(-radius, -radius, radius * 2, radius * 2)
  for (let i = 0; i < 17; i++) {
    const angle = (i / 17) * TAU + rand() * 0.3
    const reach = radius * (0.22 + rand() * 0.26)
    const x = Math.cos(angle) * reach
    const y = Math.sin(angle) * reach
    g.strokeStyle = 'rgba(255,238,242,.85)'
    g.lineWidth = radius * 0.018
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(x * 0.5 + y * 0.12, y * 0.5 - x * 0.12, x, y)
    g.stroke()
    g.fillStyle = rand() < 0.75 ? '#f2c14e' : '#b9782c'
    g.beginPath()
    g.arc(x, y, radius * (0.026 + rand() * 0.014), 0, TAU)
    g.fill()
  }
  g.restore()
}

function paintBud(g: Draw, size: number) {
  const body = g.createRadialGradient(-size * 0.2, -size * 0.9, 0, 0, -size * 0.7, size)
  body.addColorStop(0, '#f7b3c9')
  body.addColorStop(1, '#b83f6f')
  g.fillStyle = body
  g.beginPath()
  g.ellipse(0, -size * 0.75, size * 0.42, size * 0.62, 0, 0, TAU)
  g.fill()
  g.fillStyle = '#6d2f3f'
  g.beginPath()
  g.ellipse(0, -size * 0.2, size * 0.24, size * 0.34, 0, 0, TAU)
  g.fill()
}

export function createSakuraScene(): Scene {
  const view = createShaderLayer(sakuraShader)
  let w = 0
  let h = 0
  let t = 0
  let petals: Petal[] = []
  let shapes: Array<HTMLCanvasElement | null> = []
  let blurred: HTMLCanvasElement | null = null
  let branch: HTMLCanvasElement | null = null
  let reach = 0
  let lean: [number, number] = [0, 0]

  function buildPetals() {
    shapes = Array.from({ length: 6 }, (_, i) => picture(PETAL, PETAL, g => {
      const rand = mulberry32(i + 40)
      g.translate(PETAL / 2, PETAL * 0.96)
      // Loose petals curl, so some show a darker inside.
      paintPetal(g, PETAL * 0.9, rand)
      if (i % 2) {
        g.globalCompositeOperation = 'source-atop'
        const curl = g.createLinearGradient(-PETAL * 0.4, 0, PETAL * 0.4, 0)
        curl.addColorStop(0, 'rgba(140,56,100,.45)')
        curl.addColorStop(0.45, 'rgba(140,56,100,0)')
        g.fillStyle = curl
        g.fillRect(-PETAL, -PETAL, PETAL * 2, PETAL * 2)
      }
    }))
    blurred = picture(PETAL, PETAL, g => {
      const soft = g.createRadialGradient(PETAL / 2, PETAL / 2, PETAL * 0.1, PETAL / 2, PETAL / 2, PETAL / 2)
      soft.addColorStop(0, 'rgba(250,196,214,.95)')
      soft.addColorStop(0.55, 'rgba(244,170,196,.6)')
      soft.addColorStop(1, 'rgba(236,150,182,0)')
      g.fillStyle = soft
      g.fillRect(0, 0, PETAL, PETAL)
    })
  }

  /** The branch grows left and down from the top right corner of its own picture. */
  function buildBranch() {
    reach = Math.min(640, w * (w < 768 ? 0.3 : w < 1000 ? 0.38 : 0.42)) // Smaller on phones, to stay clear of the headings.
    const wide = reach * (1 + ROOM)
    const tall = reach * (TALL + ROOM)
    const rand = mulberry32(41)
    // Fourteen flowers from different angles, each in light, half shade and deep shade
    const flowers = Array.from({ length: 14 }, (_, i) => {
      const lit = picture(FLOWER, FLOWER, g => {
        g.translate(FLOWER / 2, FLOWER / 2)
        paintFlower(g, FLOWER * 0.44, i < 5 ? 0.86 + rand() * 0.14 : 0.32 + rand() * 0.46, rand)
      })
      return ['rgba(255,226,214,.06)', 'rgba(128,58,112,.34)', 'rgba(70,26,72,.62)'].map(shade => lit && picture(FLOWER, FLOWER, g => {
        g.drawImage(lit, 0, 0)
        g.globalCompositeOperation = 'source-atop'
        g.fillStyle = shade
        g.fillRect(0, 0, FLOWER, FLOWER)
      }))
    })
    const wood: Array<[number, number, number, number, number]> = []
    const twigs: Array<[number, number, number]> = []

    const grow = (x: number, y: number, angle: number, length: number, width: number, depth: number) => {
      const steps = Math.max(8, Math.round(length / 7))
      let a = angle
      let bend = 0
      let next = 0.16 + rand() * 0.12
      for (let i = 0; i < steps; i++) {
        const k = i / steps
        // Cherry wood is crooked: it bends in short, uneven stretches and lifts towards the light.
        if (rand() < 0.22) bend = (rand() - 0.5) * 0.34
        a += bend * 0.35 + (depth ? Math.cos(a) * -0.016 : (Math.PI * 0.88 - a) * 0.09) // The main branch keeps heading down and left.
        const nx = x + Math.cos(a) * (length / steps)
        const ny = y + Math.sin(a) * (length / steps)
        wood.push([x, y, nx, ny, Math.max(1.1, width * (1 - k * 0.72))])
        x = nx
        y = ny
        if (k > next && depth < 3) {
          next += (depth ? 0.17 : 0.085) + rand() * 0.08
          const side = rand() < 0.5 ? -1 : 1
          grow(x, y, a + side * (0.42 + rand() * 0.62), length * (0.3 + rand() * 0.3) * (1 - k * 0.3), width * 0.44, depth + 1)
        }
        if (depth > 0 && k > 0.15 && rand() < 0.17) twigs.push([x, y, a])
      }
      twigs.push([x, y, a])
    }
    grow(reach + 10, reach * 0.12, Math.PI * 0.95, reach * 0.76, reach * 0.03, 0)

    const scaled = (draw: (g: Draw) => void) => picture(wide * SHARP, tall * SHARP, g => { g.scale(SHARP, SHARP); g.translate(reach * ROOM, reach * ROOM); g.lineCap = 'round'; draw(g) })
    const cover = (g: Draw) => g.fillRect(-reach * ROOM, -reach * ROOM, wide, tall)
    /** Flowers hang in bunches of three to six from one point. */
    const bunches = (g: Draw, share: number, size: number, spread: number) => {
      for (const [x, y, angle] of twigs) {
        if (rand() > share) continue
        const many = 2 + Math.floor(rand() * 5)
        for (let i = 0; i < many; i++) {
          // The flowers at the back of a bunch are painted first and lie in its shade.
          const away = (0.25 + rand() * 0.75) * reach * spread * (1 - (i / many) * 0.45)
          const turn = rand() * TAU
          const fx = x + Math.cos(turn) * away
          const fy = y + Math.sin(turn) * away * 0.85
          const radius = reach * size * (0.75 + rand() * 0.5)
          g.strokeStyle = '#7c4a4c'
          g.lineWidth = Math.max(0.7, reach * 0.0018)
          g.beginPath()
          g.moveTo(x, y)
          g.quadraticCurveTo((x + fx) / 2, (y + fy) / 2 - reach * 0.008, fx, fy)
          g.stroke()
          if (rand() < 0.16) {
            g.save()
            g.translate(fx, fy)
            g.rotate(angle + turn)
            paintBud(g, radius * 0.62)
            g.restore()
            continue
          }
          const depth = (i / many) * 0.75 + rand() * 0.45 - Math.max(0, Math.sin(turn)) * 0.2
          const flower = flowers[Math.floor(rand() * flowers.length)][depth > 0.45 ? 0 : depth > 0.16 ? 1 : 2]
          if (flower) g.drawImage(flower, fx - radius, fy - radius, radius * 2, radius * 2)
        }
      }
    }

    // Flowers behind the branch: small, dark and slightly out of focus
    const behind = scaled(g => {
      bunches(g, 0.8, 0.017, 0.055)
      g.globalCompositeOperation = 'source-atop'
      g.fillStyle = 'rgba(74,26,66,.58)'
      cover(g)
    })
    const soft = behind && picture(wide * 0.7, tall * 0.7, g => g.drawImage(behind, 0, 0, wide * 0.7, tall * 0.7))

    return scaled(g => {
      if (soft) g.drawImage(soft, -reach * ROOM, -reach * ROOM, wide, tall)
      // Bark: dark below, lighter on top, with the short cross marks cherry trees have
      for (const [dx, dy, share, color] of [[0, 0, 1, '#1d1018'], [-0.1, -0.12, 0.74, '#3b232b'], [-0.16, -0.24, 0.34, '#6b4549']] as const) {
        g.strokeStyle = color
        for (const [x1, y1, x2, y2, width] of wood) {
          g.lineWidth = width * share
          g.beginPath()
          g.moveTo(x1 + dx * width, y1 + dy * width)
          g.lineTo(x2 + dx * width, y2 + dy * width)
          g.stroke()
        }
      }
      for (const [x1, y1, x2, y2, width] of wood) {
        if (width < reach * 0.008) continue
        const a = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2
        for (let i = 0; i < 3; i++) {
          const off = (rand() - 0.5) * width * 0.6
          const long = width * (0.1 + rand() * 0.18)
          const x = x1 + (x2 - x1) * rand() + Math.cos(a) * off
          const y = y1 + (y2 - y1) * rand() + Math.sin(a) * off
          g.strokeStyle = rand() < 0.5 ? 'rgba(150,108,104,.5)' : 'rgba(10,4,9,.6)'
          g.lineWidth = Math.max(0.5, width * 0.05)
          g.beginPath()
          g.moveTo(x - Math.cos(a) * long, y - Math.sin(a) * long)
          g.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long)
          g.stroke()
        }
      }
      bunches(g, 0.86, 0.0195, 0.036)
      // Dusk: warm light from the left, violet shade on the far side and below
      g.globalCompositeOperation = 'source-atop'
      const dusk = g.createLinearGradient(0, 0, reach, reach * TALL * 0.7)
      dusk.addColorStop(0, 'rgba(255,196,170,.10)')
      dusk.addColorStop(0.5, 'rgba(92,40,92,.20)')
      dusk.addColorStop(1, 'rgba(38,14,48,.55)')
      g.fillStyle = dusk
      cover(g)
    })
  }

  function make(rand: Rand, y: number): Petal {
    let pick = rand()
    let near = 0
    while (near < LAYERS.length - 1 && pick >= LAYERS[near].share) pick -= LAYERS[near++].share
    const layer = LAYERS[near]
    const between = ([low, high]: [number, number]) => low + rand() * (high - low)
    return {
      x: rand() * w, y, near, shape: Math.floor(rand() * 6),
      size: between(layer.size), speed: between(layer.speed), alpha: layer.alpha * (0.75 + rand() * 0.25),
      phase: rand() * TAU, freq: 0.4 + rand() * 0.6, sway: 14 + rand() * 26,
      rot: rand() * TAU, spin: (rand() - 0.5) * 1.6,
      flip: rand() * TAU, flipSpeed: 0.8 + rand() * 1.8,
      dx: 0, dy: 0,
    }
  }

  const across = (p: Petal, time: number) => p.x + Math.sin(time * p.freq + p.phase) * p.sway + p.dx

  function drawPetal(ctx: Draw, p: Petal, time: number) {
    const image = LAYERS[p.near].blurred ? blurred : shapes[p.shape]
    if (!image) return
    // Turning over: the petal narrows, leans, and is darkest when it is edge-on.
    const turn = Math.cos(p.flip)
    const seen = Math.max(0.12, Math.abs(turn))
    ctx.save()
    ctx.globalAlpha = p.alpha * (0.62 + seen * 0.38)
    ctx.translate(across(p, time), p.y + p.dy)
    ctx.rotate(p.rot)
    ctx.transform(1, Math.sin(p.flip) * 0.22, 0, seen * Math.sign(turn || 1), 0, 0)
    ctx.drawImage(image, -p.size / 2, -p.size / 2, p.size, p.size)
    ctx.restore()
  }

  function drawAll(ctx: Draw, falling: Petal[], time: number, still = false) {
    ctx.clearRect(0, 0, w, h)
    ctx.globalAlpha = 1
    if (view.works) view.draw(ctx, time, { lean, still })
    if (branch) {
      ctx.save()
      ctx.translate(w, 44) // Just below the top bar.
      ctx.rotate(Math.sin(time * 0.45) * 0.010 + Math.sin(time * 0.17) * 0.007)
      ctx.drawImage(branch, -reach * (1 + ROOM), -reach * ROOM, reach * (1 + ROOM), reach * (TALL + ROOM))
      ctx.restore()
    }
    for (const petal of falling) drawPetal(ctx, petal, time)
    ctx.globalAlpha = 1
  }

  return {
    init(width, height, count, palette = DEFAULT_PALETTE) {
      w = width
      h = height
      view.resize(w, h, palette, { pixels: 620_000, fps: 15 })
      buildPetals()
      branch = buildBranch()
      petals = Array.from({ length: count }, () => make(Math.random, Math.random() * h))
    },
    setCount(count) {
      while (petals.length < count) petals.push(make(Math.random, -30 - Math.random() * 80))
      petals.length = count
    },
    step(elapsedMs, pointer) {
      const dt = elapsedMs / 1000
      t += dt
      const aim = pointer ? (pointer.x / w) * 2 - 1 : 0
      lean = [lean[0] + (aim - lean[0]) * Math.min(1, dt * 1.5), 0]
      // One slow breeze moves every petal; near ones feel it more.
      const wind = -16 + Math.sin(t * 0.23) * 20 + Math.sin(t * 0.09 + 1) * 12
      for (const p of petals) {
        p.y += p.speed * dt * (0.8 + Math.abs(Math.sin(p.flip)) * 0.4)
        p.x += wind * (0.4 + p.near * 0.45) * dt
        p.rot += p.spin * dt
        p.flip += p.flipSpeed * dt
        p.dx *= 0.93
        p.dy *= 0.93
        const push = pointerImpulse(pointer, across(p, t), p.y + p.dy, 130, 4, 1)
        if (push) {
          p.dx += push[0]
          p.dy += push[1]
        }
        if (p.x > w + 50) p.x = -50
        else if (p.x < -50) p.x = w + 50
        if (p.y > h + 40) {
          p.y = -40 - Math.random() * 80
          p.x = Math.random() * w
          p.dx = p.dy = 0
        }
      }
    },
    draw(ctx) { drawAll(ctx, petals, t) },
    drawStatic(ctx) {
      const rand = mulberry32(17)
      drawAll(ctx, Array.from({ length: Math.min(60, petals.length) }, () => make(rand, rand() * h)), 0, true)
    },
    ready: view.ready,
    dispose() { view.dispose() },
  }
}
