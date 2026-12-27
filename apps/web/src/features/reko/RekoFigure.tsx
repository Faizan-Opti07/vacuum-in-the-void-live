import { useEffect, useRef } from 'react'
import { createRaccoon, HEIGHT, WIDTH, type RekoMood } from './raccoon'
import './reko.css'

const FRAME_MS = 1000 / 32

/** REKo himself, facing right. `face` shows only his head, for small places. */
export function RekoFigure({ mood = 'look', face = false }: { mood?: RekoMood; face?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const moodRef = useRef(mood)
  const [width, height] = face ? [34, 30] : [WIDTH, HEIGHT]

  useEffect(() => { moodRef.current = mood }, [mood])
  useEffect(() => {
    const canvas = ref.current
    const g = canvas?.getContext('2d')
    if (!canvas || !g) return
    const raccoon = createRaccoon(moodRef.current)
    let frame = 0
    let last = 0
    const paint = (seconds: number) => {
      // Sharp at the size he is shown, also on dense screens.
      const scale = Math.max(1, (canvas.clientWidth || width) / width) * Math.min(3, window.devicePixelRatio || 1)
      if (canvas.width !== Math.round(width * scale)) { canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale) }
      g.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
      g.clearRect(0, 0, width, height)
      g.imageSmoothingQuality = 'high'
      if (face) { g.translate(15, 17); raccoon.drawFace(g, seconds) } else raccoon.draw(g, moodRef.current, seconds)
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { paint(0); return }
    const run = (now: number) => {
      frame = requestAnimationFrame(run)
      if (now - last < FRAME_MS - 3) return
      paint(Math.min(0.1, (now - last) / 1000))
      last = now
    }
    frame = requestAnimationFrame(run)
    return () => cancelAnimationFrame(frame)
  }, [face, width, height])

  return <canvas ref={ref} className={face ? 'reko-figure face' : 'reko-figure'} style={{ aspectRatio: `${width} / ${height}` }} aria-hidden="true" />
}
