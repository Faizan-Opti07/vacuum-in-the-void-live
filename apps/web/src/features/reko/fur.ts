/*
 * Tools for animals with real-looking fur (REKo and Mano). Each part of a body is painted once, hair by hair,
 * and then moved like a puppet. The legs are worked out from where the paws stand.
 */
export type Point = [number, number]
export type Draw = CanvasRenderingContext2D
export type Rgb = [number, number, number]
export interface Part { image: HTMLCanvasElement; x: number; y: number; w: number; h: number }
const DETAIL = 6 // Pixels per unit in the painted parts.

function dice(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export const mix = (a: Rgb, b: Rgb, k: number) => a.map((value, i) => value + (b[i] - value) * Math.max(0, Math.min(1, k))) as Rgb
export const css = (color: Rgb, alpha = 1) => `rgba(${color.map(Math.round).join(',')},${alpha})`

export function part(x: number, y: number, w: number, h: number, paint: (g: Draw) => void): Part {
  const image = document.createElement('canvas')
  image.width = w * DETAIL
  image.height = h * DETAIL
  const g = image.getContext('2d')
  if (g) { g.scale(DETAIL, DETAIL); g.translate(-x, -y); g.lineCap = 'round'; paint(g) }
  return { image, x, y, w, h }
}

export interface Coat { hairs: number; long: number; flow: (x: number, y: number) => number; color: (x: number, y: number) => Rgb; mottled?: number; seed?: number }
/** Fills a shape with hair. The tips cross the outline, which makes the edge soft. */
export function fur(g: Draw, shape: string, [left, top, right, bottom]: [number, number, number, number], { hairs, long, flow, color, mottled = 0.3, seed = 1 }: Coat) {
  const path = new Path2D(shape)
  const probe = document.createElement('canvas').getContext('2d')
  const roll = dice(seed)
  g.save()
  g.clip(path)
  for (let y = top; y < bottom; y += 0.8) for (let x = left; x < right; x += 0.8) { g.fillStyle = css(color(x, y)); g.fillRect(x, y, 0.95, 0.95) }
  g.restore()
  for (let i = 0; i < hairs; i++) {
    const x = left + roll() * (right - left)
    const y = top + roll() * (bottom - top)
    if (!probe?.isPointInPath(path, x, y)) continue
    const angle = flow(x, y) + (roll() - 0.5) * 0.7
    const length = long * (0.55 + roll() * 0.75)
    const tone = roll()
    g.strokeStyle = css(mix(color(x, y), tone < 0.5 ? [38, 34, 34] : [240, 234, 224], mottled * roll()), 0.8)
    g.lineWidth = 0.16 + roll() * 0.17
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + Math.cos(angle) * length * 0.55, y + Math.sin(angle) * length * 0.55, x + Math.cos(angle + 0.25) * length, y + Math.sin(angle + 0.25) * length)
    g.stroke()
  }
}

export const place = (g: Draw, { image, x, y, w, h }: Part) => g.drawImage(image, x, y, w, h)

/** Upper and lower leg from joint to paw. `bend` says to which side the knee goes. */
export function leg(g: Draw, upper: Part, lower: Part, foot: Part, joint: Point, paw: Point, lengths: Point, bend: 1 | -1, footAngle: number) {
  const [a, b] = lengths
  const dx = paw[0] - joint[0]
  const dy = paw[1] - joint[1]
  const far = Math.max(Math.abs(a - b) + 0.1, Math.min(a + b - 0.05, Math.hypot(dx, dy)))
  const line = Math.atan2(dy, dx)
  const atJoint = line + bend * Math.acos((a * a + far * far - b * b) / (2 * a * far))
  const knee: Point = [joint[0] + Math.cos(atJoint) * a, joint[1] + Math.sin(atJoint) * a]
  g.save(); g.translate(...knee); g.rotate(Math.atan2(paw[1] - knee[1], paw[0] - knee[0]) - Math.PI / 2); place(g, lower); g.restore()
  g.save(); g.translate(...paw); g.rotate(footAngle); place(g, foot); g.restore()
  g.save(); g.translate(...joint); g.rotate(atJoint - Math.PI / 2); place(g, upper); g.restore()
}
