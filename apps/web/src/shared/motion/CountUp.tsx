import { useEffect, useRef, useState } from 'react'
import { prefersStill } from './prefersStill'

/** A number that counts up to its value. Starts from the last shown value, so changes are visible too. */
export function CountUp({ value, duration = 900 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(() => prefersStill() ? value : 0)
  const shownRef = useRef(shown)

  useEffect(() => {
    const from = shownRef.current
    const show = (next: number) => { shownRef.current = next; setShown(next) }
    if (from === value) return
    if (prefersStill()) { show(value); return }
    let frame = 0
    const start = performance.now()
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, now - start) / duration)
      show(Math.round(from + (value - from) * (1 - (1 - progress) ** 3)))
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    // Frames stop in a background tab. The real number must still end up on the page.
    const fallback = window.setTimeout(() => { cancelAnimationFrame(frame); show(value) }, duration + 400)
    return () => { cancelAnimationFrame(frame); window.clearTimeout(fallback) }
  }, [value, duration])

  return <>{shown.toLocaleString()}</>
}
