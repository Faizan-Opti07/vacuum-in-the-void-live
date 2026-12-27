// Calm skies without particles: a shader over a starfield, or daylight clouds.
import { createShaderLayer } from '../shaders/layer'
import { clearingShader, daylightShader, nebulaShader } from '../shaders/sky'
import { createStars } from './stars'
import type { Scene } from './util'

const kinds = {
  nebula: { shader: nebulaShader, stars: 0.8 },
  clearing: { shader: clearingShader, stars: 1.1 },
  daylight: { shader: daylightShader, stars: 0 },
}

export function createSkyScene(kind: keyof typeof kinds): Scene {
  const { shader, stars: density } = kinds[kind]
  const view = createShaderLayer(shader)
  let w = 0
  let h = 0
  let t = 0
  let lean: [number, number] = [0, 0]
  let stars: ReturnType<typeof createStars> | null = null

  function render(ctx: CanvasRenderingContext2D, still = false) {
    ctx.clearRect(0, 0, w, h)
    stars?.(ctx, t)
    if (view.works) view.draw(ctx, t + 40, { lean, still })
  }
  return {
    init(width, height, _count, palette) {
      w = width
      h = height
      stars = density ? createStars(w, h, 9, density) : null
      view.resize(w, h, palette, { pixels: 420_000, fps: 10 })
    },
    setCount() {},
    step(elapsedMs, pointer) {
      const dt = elapsedMs / 1000
      t += dt
      const follow = Math.min(1, dt * 1.2)
      lean = [lean[0] + ((pointer ? (pointer.x / w) * 2 - 1 : 0) - lean[0]) * follow, lean[1] + ((pointer ? (pointer.y / h) * 2 - 1 : 0) - lean[1]) * follow]
    },
    draw(ctx) { render(ctx) },
    drawStatic(ctx) { render(ctx, true) },
    ready: view.ready,
    dispose() { view.dispose() },
  }
}
