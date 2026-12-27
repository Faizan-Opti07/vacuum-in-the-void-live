// Helpers shared by the Effects_Layer scenes.

/** Deterministic PRNG so static frames are identical on every draw. */
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Rgb = [number, number, number]
export type Rand = () => number
export interface Point { x: number; y: number }
/** The four colours a scene draws with. */
export interface Palette { c1: string; c2: string; c3: string; c4: string }

export interface Scene {
  init(width: number, height: number, count: number, palette: Palette): void
  setCount(count: number): void
  step(elapsedMs: number, pointer: Point | null): void
  draw(ctx: CanvasRenderingContext2D): void
  /** One still picture, for visitors who prefer no motion. */
  drawStatic(ctx: CanvasRenderingContext2D): void
  /** Settles when a slow first picture is ready; false means the scene must start again without it. */
  ready?: Promise<boolean>
  /** Frees the graphics card when the theme changes. */
  dispose?(): void
}

export const DEFAULT_PALETTE: Palette = Object.freeze({
  c1: '#ffffff',
  c2: '#cccccc',
  c3: '#aaaaaa',
  c4: '#888888',
})

/** '#rrggbb' to [r, g, b], or `fallback` for any other string. */
export function hexToRgb(value: string, fallback: Rgb = [255, 255, 255]): Rgb {
  const m = /^#([0-9a-f]{6})$/i.exec(value.trim())
  if (!m) return fallback
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Creates an offscreen canvas, or null when the environment cannot. */
export function makeCanvas(w: number, h: number) {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w))
    canvas.height = Math.max(1, Math.round(h))
    return canvas.getContext('2d') ? canvas : null
  } catch {
    return null
  }
}

/**
 * Displacement from a pointer. `sign` +1 pushes the point away, -1 pulls it in.
 * Returns the [dx, dy] impulse in px for a point at (x, y).
 */
export function pointerImpulse(pointer: Point | null, x: number, y: number, radius: number, strength: number, sign: number): [number, number] | null {
  if (!pointer) return null
  const ox = x - pointer.x
  const oy = y - pointer.y
  const d = Math.hypot(ox, oy)
  if (d >= radius || d === 0) return null
  const f = (1 - d / radius) * strength * sign
  return [(ox / d) * f, (oy / d) * f]
}
