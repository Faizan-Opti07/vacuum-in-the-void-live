import { useEffect, useRef } from 'react'
import { createBlackHoleScene } from '@/shared/theme/scenes/blackHole'
import { createStars } from '@/shared/theme/scenes/stars'
import { blackHoleShader } from '@/shared/theme/shaders/blackHole'
import { createShaderLayer } from '@/shared/theme/shaders/layer'

/** Always the same fiery colours, so a certificate looks alike in every theme and on paper. */
const FIRE = { c1: '#ffb35c', c2: '#e0502f', c3: '#fff0d2', c4: '#ffe2bd' }
/** Place and size of the hole, in widths of the certificate. certificateSheet.css keeps the text below it. */
const PLACE = {
  sheet: { y: 0.17, r: 0.118 },
  narrow: { y: 0.3, r: 0.135 },
  card: { y: 0.225, r: 0.125 },
}
const PAPER = { width: 1123, height: 794 } // A4 landscape at 96 dots per inch

/**
 * The black hole behind a certificate: the shader of the Black Hole theme, which bends light as a real
 * one does. `still` draws one picture and frees the graphics card again, for small cards.
 */
export function CertificateSky({ still = false }: { still?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const box = canvas?.parentElement
    const ctx = canvas?.getContext('2d')
    if (!canvas || !box || !ctx) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    const view = createShaderLayer(blackHoleShader)
    let stars: ReturnType<typeof createStars> | null = null
    let size = { width: 0, height: 0 }
    let frame = 0
    let time = 4
    let last = 0
    let visible = true
    let gone = false

    function draw(once: boolean) {
      ctx!.fillStyle = '#000'
      ctx!.fillRect(0, 0, size.width, size.height)
      stars?.(ctx!, time)
      if (view.works) view.draw(ctx!, time, { still: once })
    }
    function resize(width: number, height: number) {
      if (!width || !height) return
      const sharp = Math.min(window.devicePixelRatio || 1, 2)
      size = { width, height }
      canvas!.width = width * sharp
      canvas!.height = height * sharp
      ctx!.setTransform(sharp, 0, 0, sharp, 0, 0)
      const place = still ? PLACE.card : width < 620 ? PLACE.narrow : PLACE.sheet
      const spot = { x: width / 2, y: width * place.y, r: width * place.r }
      stars = createStars(width, height, 24, 0.8)
      view.resize(width, height, FIRE, still ? { pixels: 260_000, fps: 0, spot } : { pixels: 420_000, fps: 24, spot })
      draw(true)
      if (!view.works) {
        const scene = createBlackHoleScene() // Painted by hand, when there is no graphics card.
        scene.init(width, spot.y * 2, 0, FIRE)
        ctx!.save()
        ctx!.beginPath(); ctx!.rect(0, 0, width, spot.y * 2); ctx!.clip()
        scene.drawStatic(ctx!)
        const fade = ctx!.createLinearGradient(0, spot.y * 1.3, 0, spot.y * 2) // Its glow must not end in a line.
        fade.addColorStop(0, 'rgba(0, 0, 0, 0)'); fade.addColorStop(1, '#000')
        ctx!.fillStyle = fade
        ctx!.fillRect(0, 0, width, spot.y * 2)
        ctx!.restore()
        scene.dispose?.()
      }
    }
    // Working out a picture takes long on a slow graphics card, so never twice for the same size.
    const fit = () => { if (box.clientWidth !== size.width || box.clientHeight !== size.height) resize(box.clientWidth, box.clientHeight) }
    const loop = (now: number) => {
      time += Math.min(0.1, last ? (now - last) / 1000 : 0)
      last = now
      draw(false)
      frame = requestAnimationFrame(loop)
    }
    const restart = () => {
      cancelAnimationFrame(frame)
      last = 0
      if (!still && view.works && visible && !calm.matches && !document.hidden) frame = requestAnimationFrame(loop)
    }
    // Paper has its own size, and nothing moves on it.
    const toPaper = () => { cancelAnimationFrame(frame); resize(PAPER.width, PAPER.height) }
    const fromPaper = () => { fit(); restart() }

    const sizes = new ResizeObserver(fit)
    const sight = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; restart() })
    fit()
    void view.ready.then(() => {
      if (gone) return
      resize(box.clientWidth, box.clientHeight)
      if (still) view.dispose()
      else { sizes.observe(box); sight.observe(box) }
    })
    if (!still) {
      window.addEventListener('beforeprint', toPaper)
      window.addEventListener('afterprint', fromPaper)
      document.addEventListener('visibilitychange', restart)
      calm.addEventListener('change', restart)
    }
    return () => {
      gone = true
      cancelAnimationFrame(frame)
      sizes.disconnect()
      sight.disconnect()
      window.removeEventListener('beforeprint', toPaper)
      window.removeEventListener('afterprint', fromPaper)
      document.removeEventListener('visibilitychange', restart)
      calm.removeEventListener('change', restart)
      view.dispose()
    }
  }, [still])
  return <canvas className="certificate-sky" ref={ref} aria-hidden="true" />
}
