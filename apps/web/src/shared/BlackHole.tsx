import { useEffect, useRef } from 'react'
import { useTheme } from './theme/theme'

/**
 * Binary black hole canvas, ported from docs/design/blackholes/js/binary-blackhole.js.
 * Changes from the original: colours from the active theme, cleans up after itself, pauses in a hidden tab,
 * and draws a single still frame when the visitor prefers reduced motion.
 */
const TILT = 0.38
const DISK_ANGLE = -0.15
const TAU = Math.PI * 2

const channels = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16)).join(', ')

interface Props {
  /** Horizontal centre (0-1) on wide screens, to leave room for a side panel. */
  centerX?: number
}

export function BlackHole({ centerX = 0.5 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const theme = useTheme()

  useEffect(() => {
    const canvas = canvasRef.current
    const parent = canvas?.parentElement
    const ctx = canvas?.getContext('2d')
    if (!canvas || !parent || !ctx) return

    const NEAR = channels(theme.hole?.[0] ?? theme.accent) // matter moving towards you
    const FAR = channels(theme.hole?.[1] ?? theme.accent2) // matter moving away
    let width = 0
    let height = 0
    let baseX = 0
    let baseY = 0
    let radius = 0
    let frame = 0
    let time = 0
    let microAngle = 0.9
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 }
    const trail: Array<{ x: number; y: number }> = []

    // Stored as ratios so resizing never needs new particles.
    const stars = Array.from({ length: 180 }, () => ({ x: Math.random(), y: Math.random(), size: Math.random() * 1.4 + 0.3, alpha: Math.random() * 0.7 + 0.2, twinkle: Math.random() * 0.03 + 0.01 }))
    const particles = Array.from({ length: 520 }, () => {
      const distance = 1.2 + Math.random() ** 1.8 * 3.8
      return { distance, angle: Math.random() * TAU, speed: Math.sqrt(1 / distance) * 0.012 + 0.0015, size: Math.random() * 2 + 0.7, lift: (Math.random() - 0.5) * 20 }
    })

    const dot = (x: number, y: number, r: number, color: string) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill() }
    const rotate = (x: number, y: number): [number, number] => [x * Math.cos(DISK_ANGLE) - y * Math.sin(DISK_ANGLE), x * Math.sin(DISK_ANGLE) + y * Math.cos(DISK_ANGLE)]

    function glow(x: number, y: number, inner: number, outer: number, stops: Array<[number, string]>) {
      const gradient = ctx!.createRadialGradient(x, y, inner, x, y, outer)
      stops.forEach(([offset, color]) => gradient.addColorStop(offset, color))
      ctx!.fillStyle = gradient
      ctx!.beginPath(); ctx!.arc(x, y, outer, 0, TAU); ctx!.fill()
    }

    function ring(x: number, y: number, r: number, line: number) {
      dot(x, y, r, '#000')
      ctx!.lineWidth = line
      ctx!.strokeStyle = 'rgba(255, 255, 255, .88)'
      ctx!.beginPath(); ctx!.arc(x, y, r, 0, TAU); ctx!.stroke()
    }

    function draw() {
      time += 1
      ctx!.fillStyle = '#06070b'
      ctx!.fillRect(0, 0, width, height)
      pointer.x += (pointer.targetX - pointer.x) * 0.05
      pointer.y += (pointer.targetY - pointer.y) * 0.05
      const cx = baseX + pointer.x * 0.03
      const cy = baseY + pointer.y * 0.03

      for (const star of stars) {
        let x = star.x * width
        let y = star.y * height
        const dx = x - cx
        const dy = y - cy
        const distance = Math.hypot(dx, dy)
        if (distance < radius) continue
        if (distance < radius * 3) { const bend = (radius * 21) / distance ** 2; x += dx * bend; y += dy * bend } // gravitational lensing
        dot(x, y, star.size, `rgba(220, 225, 240, ${star.alpha * (Math.sin(time * star.twinkle) * 0.2 + 0.8)})`)
      }

      for (const particle of particles) {
        particle.angle += particle.speed
        const sin = Math.sin(particle.angle)
        const flatY = sin * particle.distance * radius * TILT + particle.lift
        const [x, y] = rotate(Math.cos(particle.angle) * particle.distance * radius, flatY)
        if (flatY < 0 && Math.hypot(x, y) < radius * 0.96) continue // behind the hole
        const doppler = 1 - sin * 0.45
        const color = particle.distance < 1.5 ? '255, 252, 240' : sin < 0 ? NEAR : FAR
        dot(cx + x, cy + y, particle.size * (doppler * 0.8 + 0.4), `rgba(${color}, ${Math.min(1, 0.8 * doppler)})`)
      }

      microAngle += 0.008
      const orbit = radius * 1.85
      const [mx, my] = rotate(Math.cos(microAngle) * orbit, Math.sin(microAngle) * orbit * TILT)
      const micro = Math.max(8, radius * 0.2)
      trail.push({ x: cx + mx, y: cy + my })
      if (trail.length > 24) trail.shift()
      const drawMicro = () => {
        trail.forEach((point, index) => dot(point.x, point.y, micro * (0.7 + index * 0.02), `rgba(${NEAR}, ${(index / trail.length) * 0.12})`))
        glow(cx + mx, cy + my, micro * 0.8, micro * 2.2, [[0, 'rgba(255, 255, 255, .9)'], [0.3, `rgba(${NEAR}, .6)`], [1, `rgba(${NEAR}, 0)`]])
        ring(cx + mx, cy + my, micro, 1.5)
      }

      const behind = Math.sin(microAngle) < 0
      if (behind) drawMicro()
      glow(cx, cy, radius * 0.95, radius * 1.55, [[0, 'rgba(255, 255, 255, .92)'], [0.15, `rgba(${NEAR}, .55)`], [0.5, `rgba(${FAR}, .25)`], [1, `rgba(${FAR}, 0)`]])
      ring(cx, cy, radius, 2)
      if (!behind) drawMicro()
    }

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      width = parent!.clientWidth
      height = parent!.clientHeight
      canvas!.width = width * ratio
      canvas!.height = height * ratio
      ctx!.setTransform(ratio, 0, 0, ratio, 0, 0)
      baseX = width > 900 ? width * centerX : width / 2
      baseY = width > 900 ? height / 2 : height * 0.2
      radius = Math.min(width, height) * 0.13
      trail.length = 0
      draw()
    }

    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    const loop = () => { draw(); frame = requestAnimationFrame(loop) }
    const restart = () => { cancelAnimationFrame(frame); if (!still.matches && !document.hidden) frame = requestAnimationFrame(loop) }
    const onPointer = (event: PointerEvent) => { pointer.targetX = event.clientX - baseX; pointer.targetY = event.clientY - baseY }

    const observer = new ResizeObserver(resize)
    observer.observe(parent)
    resize()
    restart()
    window.addEventListener('pointermove', onPointer)
    document.addEventListener('visibilitychange', restart)
    still.addEventListener('change', restart)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('pointermove', onPointer)
      document.removeEventListener('visibilitychange', restart)
      still.removeEventListener('change', restart)
    }
  }, [centerX, theme])

  return <canvas className="black-hole" ref={canvasRef} aria-hidden="true" />
}
