interface ProgressRingProps {
  value: number
  color?: string
}

export function ProgressRing({ value, color = 'var(--violet)' }: ProgressRingProps) {
  const radius = 27
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - value / 100)

  return (
    <svg className="progress-ring" viewBox="0 0 68 68" role="img" aria-label={`${value}% complete`}>
      <circle cx="34" cy="34" r={radius} className="ring-track" />
      <circle
        cx="34"
        cy="34"
        r={radius}
        className="ring-value"
        style={{ stroke: color, strokeDasharray: circumference, strokeDashoffset: offset }}
      />
      <text x="34" y="38" textAnchor="middle">{value}%</text>
    </svg>
  )
}
