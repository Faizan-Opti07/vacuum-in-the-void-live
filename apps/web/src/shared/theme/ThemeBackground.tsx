import { useEffect, useRef } from 'react'
import { useStillBackground, useTheme } from './theme'

/** Animated background behind the page. Themes without a scene draw nothing. */
export function ThemeBackground() {
  const { scene } = useTheme()
  const still = useStillBackground()
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!scene) return
    let stop: (() => void) | undefined
    let gone = false
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const start = async () => {
      // Loaded only when a theme needs it.
      const { startBackground } = await import('./engine')
      if (gone || !canvasRef.current) return
      stop?.()
      const styles = getComputedStyle(document.documentElement)
      const color = (name: string) => styles.getPropertyValue(name).trim()
      stop = startBackground(canvasRef.current, scene, { c1: color('--scene-1'), c2: color('--scene-2'), c3: color('--scene-3'), c4: color('--scene-4') }, !still && !reduced.matches)
    }
    void start()
    reduced.addEventListener('change', start)
    return () => { gone = true; reduced.removeEventListener('change', start); stop?.() }
  }, [scene, still])

  if (!scene) return null
  return (
    <div className="theme-background" aria-hidden="true">
      <canvas ref={canvasRef} key={scene} />
    </div>
  )
}
