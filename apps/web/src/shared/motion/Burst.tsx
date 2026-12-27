import type { CSSProperties } from 'react'

const PIECES = Array.from({ length: 28 }, (_, index) => {
  const angle = (index / 28) * Math.PI * 2 + (index % 3) * 0.12
  const distance = 90 + (index * 37) % 80
  return { x: Math.round(Math.cos(angle) * distance * 1.5), y: Math.round(Math.sin(angle) * distance), delay: (index % 5) * 25 }
})

/** One short burst of sparks from the middle of its parent. Purely decorative. */
export function Burst() {
  return <span className="burst" aria-hidden="true">{PIECES.map((piece, index) => <i key={index} style={{ '--x': `${piece.x}px`, '--y': `${piece.y}px`, animationDelay: `${piece.delay}ms` } as CSSProperties} />)}</span>
}
