// Runs one fragment shader on its own canvas, so a scene can paint it like a picture.
// It draws at a low resolution and a low frame rate, and lowers both on a slow graphics card.
import { hexToRgb, type Palette } from '../scenes/util'
import { common, grainPixels } from './common'

const CORNERS = new Float32Array([-1, -1, 3, -1, -1, 3])
const VERTEX = 'attribute vec2 corner; void main() { gl_Position = vec4(corner, 0., 1.); }'
const NO_LEAN: [number, number] = [0, 0]
const BUDGET_MS = 9 // Longest a picture may take before the quality drops.
const LEAST_QUALITY = 0.35

export interface ShaderOptions {
  /** Pixels to draw at most; the picture is stretched to fit the page. */
  pixels: number
  /** 0 draws one picture and keeps it, for a view that is slow to work out but never changes. */
  fps: number
  /** Extra numbers for the shader, in page pixels from the top left. */
  spot?: { x: number; y: number; r: number }
}
export interface ShaderLayer {
  resize(width: number, height: number, palette: Palette, options: ShaderOptions): void
  /** False when the graphics card cannot do it: draw something simpler instead. */
  readonly works: boolean
  /** Settles when the first picture can be drawn, with false if it never will. */
  readonly ready: Promise<boolean>
  draw(ctx: CanvasRenderingContext2D, seconds: number, extras?: { lean?: [number, number]; power?: number; still?: boolean }): void
  dispose(): void
}

export function createShaderLayer(fragment: string): ShaderLayer {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true })
  const parallel = gl?.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null | undefined
  let program: WebGLProgram | null = null
  let pending: WebGLProgram | null = null
  let failed = !gl
  let timer = 0
  let shown = 0
  let done: (works: boolean) => void = () => {}
  const ready = new Promise<boolean>(resolve => { done = resolve })
  let places: Record<string, WebGLUniformLocation | null> = {}
  let width = 1
  let height = 1
  let colors: number[][] = []
  let options: ShaderOptions = { pixels: 1, fps: 1 }
  let quality = 1
  let slowdown = 1
  let drawn = -Infinity
  let pictures = 0

  /** Hands the shader to the graphics card, which may need seconds to prepare it. The page keeps running meanwhile. */
  function build() {
    program = null
    pending = null
    if (!gl) { done(false); return }
    const next = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, common + fragment]] as const) {
      const shader = gl.createShader(type)
      if (!shader) return
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(next, shader)
    }
    gl.linkProgram(next)
    pending = next
    check()
  }

  function check() {
    window.clearTimeout(timer)
    if (!gl || !pending) return
    // Asking for the result too early would stop the page until it is there.
    if (parallel && !gl.getProgramParameter(pending, parallel.COMPLETION_STATUS_KHR) && !gl.isContextLost()) { timer = window.setTimeout(check, 60); return }
    const next = pending
    pending = null
    if (gl.getProgramParameter(next, gl.LINK_STATUS)) finish(gl, next)
    else {
      if (!gl.isContextLost()) console.warn('Background shader failed:', ...(gl.getAttachedShaders(next) ?? []).map(shader => gl.getShaderInfoLog(shader)))
      failed = true
    }
    done(!failed)
  }

  function finish(gl: WebGLRenderingContext, next: WebGLProgram) {
    gl.useProgram(next)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, CORNERS, gl.STATIC_DRAW)
    const corner = gl.getAttribLocation(next, 'corner')
    gl.enableVertexAttribArray(corner)
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
    places = Object.fromEntries(['size', 'time', 'c1', 'c2', 'c3', 'c4', 'lean', 'spot', 'power'].map(name => [name, gl.getUniformLocation(next, name)]))
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, grainPixels())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    program = next
    drawn = -Infinity
    shown = performance.now()
  }

  function fit() {
    const scale = Math.min(1, Math.sqrt((options.pixels * quality) / (width * height)))
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    drawn = -Infinity
  }

  /** Reading one pixel back waits for the graphics card, which shows how long the picture really took. */
  function measure(started: number) {
    gl!.readPixels(0, 0, 1, 1, gl!.RGBA, gl!.UNSIGNED_BYTE, new Uint8Array(4))
    const spent = performance.now() - started
    if (pictures < 3 || spent < BUDGET_MS) return // The first pictures include compiling.
    if (quality > LEAST_QUALITY) { quality = Math.max(LEAST_QUALITY, quality * 0.7); fit() }
    else slowdown = Math.min(30, Math.max(slowdown, spent / BUDGET_MS))
  }

  function render(seconds: number, lean: [number, number], power: number, timed = true) {
    if (!gl || !program) return
    const started = performance.now()
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(places.size, canvas.width, canvas.height)
    gl.uniform1f(places.time, seconds)
    colors.forEach((color, i) => gl.uniform3f(places[`c${i + 1}`], color[0] / 255, color[1] / 255, color[2] / 255))
    gl.uniform2f(places.lean, lean[0], lean[1])
    gl.uniform1f(places.power, power)
    // Shaders count from the bottom left, in heights of the page.
    const { x, y, r } = options.spot ?? { x: 0, y: 0, r: 1 }
    gl.uniform3f(places.spot, x / height, 1 - y / height, r / height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    pictures += 1
    if (timed && options.fps && (pictures < 14 || pictures % 90 === 0)) measure(started)
  }

  const lost = (event: Event) => { event.preventDefault(); program = null; pending = null }
  const restored = () => { build(); drawn = -Infinity }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)
  build()

  return {
    get works() { return !failed },
    ready,
    resize(nextWidth, nextHeight, palette, nextOptions) {
      width = nextWidth
      height = nextHeight
      options = nextOptions
      colors = [palette.c1, palette.c2, palette.c3, palette.c4].map(color => hexToRgb(color))
      fit()
    },
    draw(ctx, seconds, { lean = NO_LEAN, power = 0, still = false } = {}) {
      const now = performance.now()
      if (options.fps ? now - drawn >= (1000 / options.fps) * slowdown - 4 : drawn === -Infinity) {
        const before = canvas.width
        render(seconds, lean, power)
        // Lowering the quality clears the canvas, so paint it again at once.
        if (canvas.width !== before) render(seconds, lean, power, false)
        if (program) drawn = now
      }
      if (!program) return // Not ready yet: the plain backdrop shows.
      const before = ctx.globalAlpha
      ctx.globalAlpha = still ? 1 : Math.min(1, (now - shown) / 900)
      ctx.drawImage(canvas, 0, 0, width, height)
      ctx.globalAlpha = before
    },
    dispose() {
      window.clearTimeout(timer)
      pending = null
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
