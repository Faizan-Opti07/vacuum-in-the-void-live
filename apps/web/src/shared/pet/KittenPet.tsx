import { useEffect, useRef } from 'react'
import { createHearts, createHeartsPicture } from './hearts'
import { createKittenPicture, FLOOR, HEIGHT, UNIT, WIDTH } from './kitten3d'
import { createKittenPose } from './kittenPose'
import { createKittenWalk } from './kittenWalk'
import { usePet } from './petChoice'
import './pet.css'

/** From the middle of him down to the ground, in page pixels. */
const FEET = 14 * UNIT
/** From the middle of him up to just above his ears. */
const HEAD = 18 * UNIT
const SLOW_MS = 30
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

/** Mano, the kitten who strolls and jumps after the pointer and sits down beside it. Clicks go straight through him. */
export function KittenPet() {
  return usePet() === 'kitten' ? <Kitten /> : null
}

function Kitten() {
  const rootRef = useRef<HTMLDivElement>(null)
  const holderRef = useRef<HTMLDivElement>(null)
  const shadowRef = useRef<HTMLElement>(null)
  const heartsRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const root = rootRef.current!
    const shadow = shadowRef.current!
    const holder = holderRef.current!
    const canvas = document.createElement('canvas')
    holder.append(canvas)
    const picture = createKittenPicture(canvas)
    const pose = createKittenPose()
    const hearts = createHearts()
    const drawHearts = createHeartsPicture(heartsRef.current!)
    let walk: ReturnType<typeof createKittenWalk> | null = null
    let pointer = { x: 0, y: 0 }
    let frame = 0
    let last = 0
    let usual = 16
    let fine = 1

    const run = (now: number) => {
      frame = requestAnimationFrame(run)
      const it = walk!
      const seconds = Math.min(0.05, (now - last) / 1000)
      // On a slow graphics card he is drawn with fewer pixels.
      usual += (Math.min(100, now - last) - usual) * 0.03
      if (usual > SLOW_MS && fine > 0.4) { fine *= 0.7; usual = 16 }
      last = now
      const before = it.mood
      it.step(seconds, pointer, window.innerWidth, window.innerHeight)
      // He is glad to have arrived, and a little later he throws a big heart. Never while somebody types.
      if (it.mood !== before && !root.classList.contains('resting')) {
        if (before === 'walk' && it.mood === 'sit') hearts.float(it.x, it.y - HEAD)
        if (it.mood === 'love') hearts.big(it.x, it.y - HEAD)
      }
      hearts.step(seconds, window.innerWidth, window.innerHeight)
      drawHearts(hearts.all, window.innerWidth, window.innerHeight)
      const look = it.mood === 'walk' ? 0.35 * Math.cos(it.heading) : wrap((it.pointerSide < 0 ? Math.PI - 0.6 : 0.6) - it.heading)
      picture.draw(pose(it.mood, it.speed / UNIT, look, seconds), it.heading, fine)
      root.style.transform = `translate(${it.x - WIDTH / 2}px, ${it.y + FEET + FLOOR - HEIGHT}px)`
      holder.style.transform = `translateY(${-it.lift}px)`
      shadow.style.transform = `scale(${1 - Math.min(0.55, it.lift / 90)})`
      shadow.style.opacity = String(1 - Math.min(0.7, it.lift / 70))
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      pointer = { x: event.clientX, y: event.clientY }
      root.classList.remove('resting')
      if (walk) return
      // He starts not far away, where there is more room.
      const from = pointer.x < window.innerWidth / 2 ? 1 : -1
      walk = createKittenWalk({ x: pointer.x + from * Math.min(280, window.innerWidth / 2 - 50), y: Math.min(window.innerHeight - 40, pointer.y + 60) })
      root.classList.add('here')
      last = performance.now()
      frame = requestAnimationFrame(run)
    }
    const onDown = () => { if (walk?.purr()) hearts.float(walk.x, walk.y - HEAD, 3) }
    // He fades while you type, so terminals and answers stay readable.
    const onType = () => root.classList.add('resting')
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('keydown', onType)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onType)
      picture.dispose()
      canvas.remove()
    }
  }, [])

  return (
    <>
      <canvas ref={heartsRef} className="kitten-hearts" aria-hidden="true" />
      <div ref={rootRef} className="kitten-pet" style={{ width: WIDTH, height: HEIGHT }} aria-hidden="true">
        <i ref={shadowRef} className="kitten-shadow" />
        <div ref={holderRef} />
      </div>
    </>
  )
}
