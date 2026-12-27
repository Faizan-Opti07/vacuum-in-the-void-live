/* The love hearts of Mano: small ones that float up, and a big one that rises, bursts and rains down to the bottom of the window. */

export interface Heart {
  kind: 'float' | 'big' | 'mini'
  x: number; y: number; vx: number; vy: number
  /** Width in pixels. */
  size: number
  angle: number; spin: number
  age: number; delay: number
  /** Which of the three colours. */
  tint: number
  /** The big one: where it starts and where it bursts. */
  from: number; top: number
  /** Seconds since it came to lie on the ground, or -1. */
  lying: number
}

const RISE = 1.05
/** The big heart beats twice at the top before it bursts. */
const BEAT = 0.7
const FLOAT_LIFE = 1.9
const LIE = 1.5
const FADE = 0.8
const GRAVITY = 560
const DRAG = 2
export const MINI_HEARTS = 54
const BIG = 58
const MOST = 160

/** The outline of a heart, from -1 to 1 in both directions, y down. */
const outline = (t: number) => ({ x: Math.sin(t) ** 3, y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 })
const between = (low: number, high: number, random: () => number) => low + (high - low) * random()

export function createHearts(random = Math.random) {
  let all: Heart[] = []
  const add = (heart: Partial<Heart> & Pick<Heart, 'kind' | 'x' | 'y' | 'size'>) => {
    if (all.length < MOST) all.push({ vx: 0, vy: 0, angle: 0, spin: 0, age: 0, delay: 0, tint: Math.floor(random() * 3), from: heart.y, top: heart.y, lying: -1, ...heart })
  }
  const burst = (big: Heart, width: number) => {
    for (let i = 0; i < MINI_HEARTS; i++) {
      // The outer ones keep the shape of a heart for a moment, the others fill it.
      const { x, y } = outline((i / MINI_HEARTS) * Math.PI * 4)
      const force = i % 2 ? between(110, 330, random) : between(400, 440, random)
      add({ kind: 'mini', x: Math.max(10, Math.min(width - 10, big.x + x * 16)), y: big.y + y * 16, vx: x * force, vy: y * force - 60, size: between(9, 19, random), angle: between(-0.5, 0.5, random), spin: between(-2.4, 2.4, random) })
    }
  }

  return {
    get all() { return all },
    /** A few small ones that float up from him. */
    float(x: number, y: number, count = 5) {
      for (let i = 0; i < count; i++) add({ kind: 'float', x: x + between(-16, 16, random), y, vx: between(-14, 14, random), vy: between(-62, -40, random), size: between(10, 17, random), delay: i * 0.2, angle: between(-0.25, 0.25, random) })
    },
    /** The big one. It goes up as far as there is room, at most `height` pixels. */
    big(x: number, y: number, height = 300) {
      add({ kind: 'big', x, y, size: BIG, tint: 0, top: Math.max(Math.min(y, 70), y - height) })
    },
    step(seconds: number, width: number, height: number) {
      const bursting: Heart[] = []
      all = all.filter(heart => {
        if (heart.delay > 0) { heart.delay -= seconds; return true }
        heart.age += seconds
        if (heart.kind === 'big') {
          const at = Math.min(1, heart.age / RISE)
          heart.y = heart.from + (heart.top - heart.from) * (1 - (1 - at) ** 3)
          if (heart.age < RISE + BEAT) return true
          bursting.push(heart)
          return false
        }
        if (heart.kind === 'float') {
          heart.x += (heart.vx + Math.sin(heart.age * 4 + heart.size) * 12) * seconds
          heart.y += heart.vy * seconds
          return heart.age < FLOAT_LIFE
        }
        if (heart.lying >= 0) { heart.lying += seconds; heart.y = height - heart.size / 2; return heart.lying < LIE + FADE }
        const slow = Math.exp(-DRAG * seconds)
        heart.vx *= slow
        heart.vy = heart.vy * slow + GRAVITY * seconds
        heart.x += (heart.vx + Math.sin(heart.age * 2.6 + heart.size * 3) * 26) * seconds
        heart.y += heart.vy * seconds
        heart.angle += heart.spin * seconds
        const side = heart.size / 2
        if (heart.x < side || heart.x > width - side) { heart.x = Math.max(side, Math.min(width - side, heart.x)); heart.vx *= -0.5 }
        if (heart.y > height - side) {
          heart.y = height - side
          // One small bounce, then it stays down.
          if (heart.vy > 130) { heart.vy *= -0.34; heart.spin *= 0.4 } else heart.lying = 0
        }
        return true
      })
      bursting.forEach(heart => burst(heart, width))
    },
  }
}

/** How large and how visible a heart is at this moment. */
export function lookOf(heart: Heart) {
  if (heart.delay > 0) return { scale: 0, alpha: 0 }
  if (heart.kind === 'big') {
    const beat = Math.max(0, heart.age - RISE) / BEAT
    return { scale: 0.25 + 0.75 * Math.min(1, heart.age / (RISE * 0.8)) + 0.2 * Math.sin(beat * Math.PI * 2) ** 2 * (0.6 + beat), alpha: 1 }
  }
  if (heart.kind === 'float') return { scale: Math.min(1, 0.3 + heart.age * 3), alpha: Math.min(1, heart.age * 6, (FLOAT_LIFE - heart.age) * 1.6) }
  return { scale: Math.min(1, 0.4 + heart.age * 4), alpha: heart.lying > LIE ? Math.max(0, 1 - (heart.lying - LIE) / FADE) : 1 }
}

const TINTS = [['#ff7d98', '#e2214e', '#8d0b2f'], ['#ffa3b8', '#f04f78', '#a81c49'], ['#ff6a72', '#c9183a', '#6f0720']]
const SPRITE = 160

/** A heart like polished glass, lit from the upper left. */
function paint([light, middle, dark]: string[]) {
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = SPRITE
  const c = sprite.getContext('2d')!
  const half = SPRITE / 2
  const shape = new Path2D()
  for (let i = 0; i <= 80; i++) { const { x, y } = outline((i / 80) * Math.PI * 2); shape.lineTo(half + x * half * 0.94, half * 0.94 + y * half * 0.94) }
  const body = c.createRadialGradient(half * 0.62, half * 0.5, half * 0.05, half, half * 0.95, half * 1.15)
  body.addColorStop(0, light); body.addColorStop(0.45, middle); body.addColorStop(1, dark)
  c.fillStyle = body
  c.fill(shape)
  c.save()
  c.clip(shape)
  // Light that comes through at the lower edge, and the reflection of a window
  const glow = c.createRadialGradient(half * 1.12, half * 1.42, 0, half * 1.12, half * 1.42, half * 0.6)
  glow.addColorStop(0, 'rgba(255,170,180,.42)'); glow.addColorStop(1, 'rgba(255,170,180,0)')
  c.fillStyle = glow
  c.fillRect(0, 0, SPRITE, SPRITE)
  c.translate(half * 0.52, half * 0.42)
  c.rotate(-0.6)
  c.scale(1, 0.5)
  const shine = c.createRadialGradient(0, 0, 0, 0, 0, half * 0.34)
  shine.addColorStop(0, 'rgba(255,255,255,.85)'); shine.addColorStop(0.5, 'rgba(255,255,255,.3)'); shine.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = shine
  c.fillRect(-half, -half, SPRITE, SPRITE)
  c.restore()
  return sprite
}

/** Draws them on a canvas over the whole window. It costs nothing while there are none. */
export function createHeartsPicture(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')
  const sprites = TINTS.map(paint)
  let empty = true
  return (hearts: Heart[], width: number, height: number) => {
    if (!c || (empty && !hearts.length)) return
    const fine = Math.min(2, window.devicePixelRatio || 1)
    if (canvas.width !== Math.round(width * fine) || canvas.height !== Math.round(height * fine)) { canvas.width = Math.round(width * fine); canvas.height = Math.round(height * fine) }
    c.setTransform(fine, 0, 0, fine, 0, 0)
    c.clearRect(0, 0, width, height)
    for (const heart of hearts) {
      const { scale, alpha } = lookOf(heart)
      if (alpha <= 0) continue
      const size = heart.size * scale
      c.save()
      c.globalAlpha = alpha
      c.translate(heart.x, heart.y)
      c.rotate(heart.angle)
      c.drawImage(sprites[heart.tint], -size / 2, -size / 2, size, size)
      c.restore()
    }
    empty = !hearts.length
  }
}
