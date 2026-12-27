import { createAuroraScene } from './scenes/aurora'
import { createBlackHoleScene } from './scenes/blackHole'
import { createIceScene } from './scenes/ice'
import { createSakuraScene } from './scenes/sakura'
import { createSkyScene } from './scenes/sky'
import { createSolarFlareScene } from './scenes/solarFlare'
import type { Palette, Point, Scene } from './scenes/util'
import type { SceneId } from './theme'

/** How to draw each background, the most particles it may use on a Full HD screen, and for calm ones a lower frame rate. */
const scenes: Record<SceneId, { create: () => Scene; most: number; fps?: number }> = {
  'solar-flare': { create: createSolarFlareScene, most: 500 },
  'black-hole': { create: createBlackHoleScene, most: 400 },
  ice: { create: createIceScene, most: 900 },
  aurora: { create: createAuroraScene, most: 160, fps: 20 },
  sakura: { create: createSakuraScene, most: 180 },
  nebula: { create: () => createSkyScene('nebula'), most: 0, fps: 10 },
  clearing: { create: () => createSkyScene('clearing'), most: 0, fps: 10 },
  daylight: { create: () => createSkyScene('daylight'), most: 0, fps: 10 },
}

const LONGEST_STEP_MS = 50
const FRAMES_PER_CHECK = 60

/** Draws a theme's background on a canvas. On slow computers it draws fewer particles. */
export function startBackground(canvas: HTMLCanvasElement, id: SceneId, palette: Palette, moving: boolean) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return () => {}
  const { create, fps } = scenes[id]
  const scene = create()
  let pointer: Point | null = null
  let most = 0
  let count = 0
  let frame = 0
  let last = 0
  let frames = 0
  let spent = 0

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const width = Math.max(1, canvas.clientWidth)
    const height = Math.max(1, canvas.clientHeight)
    canvas.width = width * ratio
    canvas.height = height * ratio
    ctx!.setTransform(ratio, 0, 0, ratio, 0, 0)
    const share = Math.min(width < 768 ? 0.5 : 1, (width * height) / (1920 * 1080))
    most = Math.round(scenes[id].most * share)
    count = most
    scene.init(width, height, count, palette)
    if (!moving) scene.drawStatic(ctx!)
  }

  function matchSpeed() {
    const average = spent / frames
    const next = average > 20 ? Math.max(Math.ceil(most * 0.2), Math.floor(count * 0.75)) : average < 14 ? Math.min(most, Math.ceil(count * 1.1)) : count
    if (next !== count) scene.setCount(count = next)
    frames = 0
    spent = 0
  }

  function loop(now: number) {
    if (fps && now - last < 1000 / fps - 4) { frame = requestAnimationFrame(loop); return }
    const elapsed = Math.min(Math.max(now - last, 0), fps ? 1000 / fps + LONGEST_STEP_MS : LONGEST_STEP_MS)
    last = now
    spent += elapsed
    if (!fps && ++frames === FRAMES_PER_CHECK) matchSpeed()
    scene.step(elapsed, pointer)
    scene.draw(ctx!)
    frame = requestAnimationFrame(loop)
  }
  function restart() {
    cancelAnimationFrame(frame)
    if (!moving || document.hidden) return
    last = performance.now()
    frame = requestAnimationFrame(loop)
  }

  let resizeTimer = 0
  const onResize = () => { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(resize, 150) }
  const onPointer = (event: PointerEvent) => { pointer = event.pointerType === 'mouse' ? { x: event.clientX, y: event.clientY } : null }
  resize()
  restart()
  let stopped = false
  void scene.ready?.then(works => {
    if (stopped) return
    if (!works) resize()
    else if (!moving) scene.drawStatic(ctx)
  })
  window.addEventListener('resize', onResize)
  window.addEventListener('pointermove', onPointer, { passive: true })
  document.addEventListener('visibilitychange', restart)
  return () => {
    cancelAnimationFrame(frame)
    stopped = true
    scene.dispose?.()
    window.clearTimeout(resizeTimer)
    window.removeEventListener('resize', onResize)
    window.removeEventListener('pointermove', onPointer)
    document.removeEventListener('visibilitychange', restart)
  }
}
