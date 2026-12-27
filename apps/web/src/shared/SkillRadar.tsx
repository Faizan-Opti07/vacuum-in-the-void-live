import type { CategoryStats } from '@/features/progress/progressStore'

const CENTER = 120
const RADIUS = 90

/** Share of tasks finished in each track. Axes run clockwise from the top, in list order. */
export function SkillRadar({ categories }: { categories: CategoryStats[] }) {
  const values = categories.map(row => row.tasksTotal ? row.tasksDone / row.tasksTotal : 0)
  const point = (index: number, scale: number) => {
    const angle = (Math.PI * 2 * index) / values.length - Math.PI / 2
    return { x: CENTER + Math.cos(angle) * RADIUS * scale, y: CENTER + Math.sin(angle) * RADIUS * scale }
  }
  const polygon = (scaleAt: (index: number) => number) => values.map((_, index) => { const { x, y } = point(index, scaleAt(index)); return `${x},${y}` }).join(' ')
  const summary = categories.map((row, index) => `${row.category} ${Math.round(values[index] * 100)}%`).join(', ')

  return (
    <div className="skill-radar">
      <svg viewBox="0 0 240 240" role="img" aria-label={`Tasks finished per track: ${summary}`}>
        {[0.25, 0.5, 0.75, 1].map(scale => <polygon key={scale} className="radar-ring" points={polygon(() => scale)} />)}
        {values.map((_, index) => { const end = point(index, 1); return <line key={index} className="radar-ring" x1={CENTER} y1={CENTER} x2={end.x} y2={end.y} /> })}
        <polygon className="radar-fill" points={polygon(index => Math.max(0.03, values[index]))} />
        {values.map((_, index) => { const label = point(index, 1.16); return <text key={index} x={label.x} y={label.y + 4}>{index + 1}</text> })}
      </svg>
      <ol>{categories.map(row => <li key={row.category}>{row.category}</li>)}</ol>
    </div>
  )
}
