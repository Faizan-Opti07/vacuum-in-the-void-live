// A natural starfield: many faint stars, few bright ones, each with the slight colour of its heat.
import { makeCanvas, mulberry32, type Rgb } from './util'

const HEAT: Rgb[] = [[170, 196, 255], [206, 220, 255], [255, 255, 255], [255, 240, 214], [255, 212, 168]]
interface Bright { x: number; y: number; r: number; tint: Rgb; rate: number; phase: number }

export function createStars(width: number, height: number, seed: number, density = 1) {
  const sharp = Math.min(window.devicePixelRatio || 1, 2)
  const rand = mulberry32(seed)
  const many = Math.round((width * height) / 1500 * density)
  const sky = makeCanvas(width * sharp, height * sharp)
  const g = sky?.getContext('2d')
  const bright: Bright[] = []
  if (g) {
    g.scale(sharp, sharp)
    for (let i = 0; i < many; i++) {
      const light = Math.pow(rand(), 5) // Almost all stars are faint.
      const x = rand() * width
      const y = rand() * height
      const tint = HEAT[Math.floor(rand() * HEAT.length)]
      const r = 0.35 + light * 0.95
      g.fillStyle = `rgba(${tint.join(',')},${0.16 + light * 0.8})`
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
      if (light > 0.6 && bright.length < 40) bright.push({ x, y, r, tint, rate: 0.6 + rand() * 1.4, phase: rand() * 6.3 })
    }
  }
  return (ctx: CanvasRenderingContext2D, time: number) => {
    if (sky) ctx.drawImage(sky, 0, 0, width, height)
    // The brightest ones glow and tremble a little, as seen through air.
    for (const star of bright) {
      const size = star.r * (5.5 + 1.8 * Math.sin(time * star.rate + star.phase))
      const halo = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, size)
      halo.addColorStop(0, `rgba(${star.tint.join(',')},.5)`)
      halo.addColorStop(0.25, `rgba(${star.tint.join(',')},.14)`)
      halo.addColorStop(1, `rgba(${star.tint.join(',')},0)`)
      ctx.fillStyle = halo
      ctx.fillRect(star.x - size, star.y - size, size * 2, size * 2)
    }
  }
}
