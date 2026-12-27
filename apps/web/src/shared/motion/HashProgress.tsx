import { useEffect, useState } from 'react'
import { prefersStill } from './prefersStill'

const HEX = '0123456789abcdef'
const noise = () => Array.from({ length: 40 }, () => HEX[Math.floor(Math.random() * 16)]).join('')

/** Shown while a file is being hashed: a bar that fills, and digits that keep changing. */
export function HashProgress({ duration }: { duration: number }) {
  const [digits, setDigits] = useState(noise)
  useEffect(() => {
    if (prefersStill()) return
    const timer = window.setInterval(() => setDigits(noise()), 70)
    return () => window.clearInterval(timer)
  }, [])
  return <span className="hash-progress"><span aria-hidden="true">{digits}…</span><span className="visually-hidden">Hashing…</span><i style={{ animationDuration: `${duration}ms` }} /></span>
}
