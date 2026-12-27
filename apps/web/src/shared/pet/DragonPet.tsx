import { useEffect, useRef } from 'react'
import { useTheme } from '@/shared/theme/theme'
import { createDragon, type Dragon } from './dragon'
import { dragonColors, drawDragon } from './drawDragon'
import { usePet } from './petChoice'
import './pet.css'

/** His size on the screen. He moves and is drawn in a world of his own, which is shrunk by this much, so all of him keeps its proportions. */
const SIZE = 0.74

/** Hun-Tiandi, the small dragon that keeps the pointer company. He never blocks a click. */
export function DragonPet() {
  return usePet() === 'dragon' ? <Pet /> : null
}

function Pet() {
  const theme = useTheme()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragonRef = useRef<Dragon | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const colors = dragonColors(theme.accent, theme.accent2)
    let pointer = dragonRef.current?.pointer ?? null // Still known after a theme change.
    let frame = 0
    let last = 0

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      canvas!.width = window.innerWidth * ratio
      canvas!.height = window.innerHeight * ratio
      ctx!.setTransform(ratio * SIZE, 0, 0, ratio * SIZE, 0, 0)
    }
    function loop(now: number) {
      const dragon = dragonRef.current
      if (dragon && pointer) {
        const width = window.innerWidth / SIZE
        const height = window.innerHeight / SIZE
        dragon.step((now - last) / 1000, pointer, width, height)
        ctx!.clearRect(0, 0, width, height)
        drawDragon(ctx!, dragon, colors, theme.scene)
      }
      last = now
      frame = requestAnimationFrame(loop)
    }
    function restart() {
      cancelAnimationFrame(frame)
      if (document.hidden) return
      last = performance.now()
      frame = requestAnimationFrame(loop)
    }
    function onMove(event: PointerEvent) {
      if (event.pointerType === 'touch') return
      pointer = { x: event.clientX / SIZE, y: event.clientY / SIZE }
      // The first time, he flies in from the nearest side of the window.
      const width = window.innerWidth / SIZE
      const fromLeft = pointer.x < width / 2
      dragonRef.current ??= createDragon({ x: fromLeft ? -40 : width + 40, y: pointer.y }, fromLeft ? 1 : -1)
    }
    function onDown(event: PointerEvent) {
      if (event.pointerType !== 'touch') dragonRef.current?.sparkle(dragonRef.current.body[0])
    }
    // He steps back and does not dance while you type, so terminals and answers stay readable.
    const onType = () => { canvas.classList.add('resting'); dragonRef.current?.settle() }
    const onWake = () => canvas.classList.remove('resting')

    resize()
    restart()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointermove', onWake, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('keydown', onType)
    document.addEventListener('visibilitychange', restart)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointermove', onWake)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onType)
      document.removeEventListener('visibilitychange', restart)
    }
  }, [theme])

  return <canvas ref={canvasRef} className="dragon-pet" aria-hidden="true" />
}
