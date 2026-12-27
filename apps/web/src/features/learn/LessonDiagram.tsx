import type { Lesson } from './lessons'

const WIDTH = 640
const CENTER = 118

/** The lesson's nodes in a row. The message of the current step travels between two of them. */
export function LessonDiagram({ lesson, stepIndex }: { lesson: Lesson; stepIndex: number }) {
  const step = lesson.steps[stepIndex]
  const gap = WIDTH / lesson.nodes.length
  const x = (index: number) => gap * index + gap / 2
  const still = step.from === step.to
  const middle = (x(step.from) + x(step.to)) / 2
  const height = 44 + Math.abs(step.to - step.from) * 16
  // Forward messages pass above the nodes, replies pass below.
  const bend = step.to > step.from ? CENTER - height * 2 : CENTER + height * 2
  const path = `M${x(step.from)} ${CENTER}Q${middle} ${bend} ${x(step.to)} ${CENTER}`
  const labelY = still ? CENTER - 56 : (CENTER + bend) / 2 + (step.to > step.from ? -10 : 18)
  const labelWidth = step.label.length * 7.4 + 22
  return (
    <svg className={`lesson-diagram ${step.tone ?? ''}`} viewBox={`0 0 ${WIDTH} 236`} role="img" aria-label={still ? `${lesson.nodes[step.from]}: ${step.label}` : `${lesson.nodes[step.from]} to ${lesson.nodes[step.to]}: ${step.label}`}>
      <line className="lesson-base" x1={x(0)} x2={x(lesson.nodes.length - 1)} y1={CENTER} y2={CENTER} />
      {!still && <path className="lesson-route" key={`route-${stepIndex}`} pathLength={1} d={path} />}
      {lesson.nodes.map((node, index) => (
        <g key={node} className={`lesson-node ${index === step.from ? 'from' : ''} ${index === step.to ? 'to' : ''}`}>
          <circle cx={x(index)} cy={CENTER} r="33" />
          <text x={x(index)} y={CENTER + 4}>{node}</text>
        </g>
      ))}
      {!still && <circle className="lesson-message" key={`message-${stepIndex}`} r="7" style={{ offsetPath: `path('${path}')` }} />}
      <g className="lesson-tag" key={`tag-${stepIndex}`}><rect x={middle - labelWidth / 2} y={labelY - 15} width={labelWidth} height="22" rx="11" /><text x={middle} y={labelY}>{step.label}</text></g>
    </svg>
  )
}
