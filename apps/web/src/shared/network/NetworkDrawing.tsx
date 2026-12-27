import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import '@/shared/motion/motion.css'
import { DRAG_TYPE, HOP_MS, onTable, type DrawnCable, type DrawnDevice, type Point, type Shape } from './table'
import './networkDrawing.css'

/* The table with devices and cables. Used by the lab "Build Your First LAN" and by the learner's own networks. */

const STEP: Record<string, [number, number]> = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }

/** The devices, drawn around their own middle. */
export function DeviceShape({ shape }: { shape: Shape }) {
  switch (shape) {
    case 'pc': return <><path className="lan-side" d="M-8 13h16l3 10h-22z" /><rect className="lan-body" x="-27" y="-24" width="54" height="38" rx="4" /><rect className="lan-screen" x="-22" y="-19" width="44" height="27" rx="2" /><path className="lan-ink" d="M-16-12h14M-16-6h22M-16 0h10" /></>
    case 'laptop': return <><rect className="lan-body" x="-24" y="-22" width="48" height="33" rx="4" /><rect className="lan-screen" x="-19" y="-17" width="38" height="23" rx="2" /><path className="lan-ink" d="M-13-10h12M-13-4h20" /><path className="lan-side" d="M-24 12h48l8 9h-64z" /></>
    case 'switch': return <><path className="lan-side" d="M-38-8l10-9h66l-10 9z" /><path className="lan-side" d="M28-8l10-9v20l-10 9z" /><rect className="lan-body" x="-38" y="-8" width="66" height="20" rx="1" /><path className="lan-ink" d="M-20-12h16m-4-2 4 2-4 2M22-12H8m4-2-4 2 4 2" />{[0, 1, 2, 3, 4, 5].map(i => <rect className="lan-port" key={i} x={-33 + i * 10} y="0" width="7" height="6" rx="1" />)}</>
    case 'router': return <><path className="lan-side" d="M-32-6v14c0 8 14 13 32 13s32-5 32-13V-6z" /><ellipse className="lan-body" cy="-6" rx="32" ry="13" /><path className="lan-ink" d="M-20-6h13m-4-3 4 3-4 3M20-6H7m4-3-4 3 4 3M0-9v-6m-3 2 3-3 3 3M0-3v6m-3-2 3 3 3-3" /></>
    case 'firewall': return <><rect className="lan-body" x="-29" y="-22" width="58" height="42" rx="3" /><path className="lan-ink" d="M-29-8h58M-29 6h58M-9-22v14M12-22v14M-19-8V6M2-8V6M20-8V6M-9 6v14M12 6v14" /></>
    case 'database': return <><path className="lan-side" d="M-24-18v32c0 6 11 10 24 10s24-4 24-10v-32z" /><path className="lan-ink" d="M-24-3c0 6 11 9 24 9s24-3 24-9" /><ellipse className="lan-body" cy="-18" rx="24" ry="9" /></>
    default: return <><rect className="lan-body" x="-19" y="-30" width="38" height="54" rx="4" />{[-24, -11, 2].map(y => <g key={y}><rect className="lan-screen" x="-14" y={y} width="28" height="9" rx="2" /><circle className="lan-led" cx="9" cy={y + 4.5} r="1.8" /></g>)}<path className="lan-ink" d="M-9 18h18" /></>
  }
}

/** The envelope that travels along the cables. With `back` it returns to the start; `lost` marks where it was stopped. Give every trip its own key. */
export function Packet({ points, back, lost }: { points: Point[]; back?: boolean; lost?: boolean }) {
  const ref = useRef<SVGGElement>(null)
  useEffect(() => {
    const route = back ? [...points, ...points.slice(0, -1).reverse()] : points
    if (!route.length) return
    const stops = route.length > 1 ? route : [...route, ...route]
    const animation = ref.current?.animate(stops.map(point => ({ transform: `translate(${point.x}px, ${point.y}px)`, easing: 'ease-in-out' })), { duration: HOP_MS * (stops.length - 1), fill: 'both' })
    return () => animation?.cancel()
    // Only a new packet starts a new trip.
  }, [])
  const last = points.at(-1)
  if (!last) return null
  return (
    <>
      <g ref={ref} className="lan-packet"><rect x="-13" y="-9" width="26" height="18" rx="3" /><path d="m-12-7 12 9 12-9" /></g>
      {lost && <g className="lan-lost" style={{ animationDelay: `${HOP_MS * (points.length - 1)}ms` }} transform={`translate(${last.x + 25} ${last.y - 27})`}><circle r="10" /><path d="m-4-4 8 8m0-8-8 8" /></g>}
    </>
  )
}

interface Props {
  width: number
  height: number
  devices: DrawnDevice[]
  cables: DrawnCable[]
  mode: 'select' | 'cable'
  selected: string | null
  /** The first end of a cable that is being made. */
  cableFrom: string | null
  /** A device or a cable, or null for the empty table. */
  onSelect: (id: string | null, byKeyboard: boolean) => void
  /** A device was clicked while making a cable. */
  onConnect: (id: string) => void
  onMove: (id: string, to: Point) => void
  onRemove: () => void
  onDrop: (kind: string, at: Point) => void
  children?: ReactNode
}

export function NetworkDrawing({ width, height, devices, cables, mode, selected, cableFrom, onSelect, onConnect, onMove, onRemove, onDrop, children }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null)

  // Browsers ignore touch-action inside a drawing: without this, a finger on a device scrolls the page instead of moving the device.
  // While making cables a tap has to stay a click.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg || mode === 'cable') return
    const hold = (event: TouchEvent) => { if ((event.target as Element).closest('.lan-device')) event.preventDefault() }
    svg.addEventListener('touchstart', hold, { passive: false })
    return () => svg.removeEventListener('touchstart', hold)
  }, [mode])

  /** From the screen to the units of the drawing. */
  function toDrawing(event: { clientX: number; clientY: number }): Point {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svgRef.current!.getScreenCTM()!.inverse())
    return { x: point.x, y: point.y }
  }
  function grab(event: PointerEvent, item: DrawnDevice) {
    if (mode === 'cable' || event.button !== 0) return
    const point = toDrawing(event)
    drag.current = { id: item.id, dx: item.x - point.x, dy: item.y - point.y }
    svgRef.current!.setPointerCapture(event.pointerId)
    onSelect(item.id, false)
  }
  function dragTo(event: PointerEvent) {
    const held = drag.current
    if (!held) return
    const point = toDrawing(event)
    const to = onTable({ x: point.x + held.dx, y: point.y + held.dy }, width, height)
    const item = devices.find(device => device.id === held.id)
    if (item && (item.x !== to.x || item.y !== to.y)) onMove(held.id, to)
  }
  function onKey(event: KeyboardEvent, id: string, item?: DrawnDevice) {
    const step = item && STEP[event.key]
    if (step) { event.preventDefault(); onMove(id, onTable({ x: item.x + step[0], y: item.y + step[1] }, width, height)) }
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (item && mode === 'cable') onConnect(id); else onSelect(id, true) }
    else if (event.key === 'Delete' && selected === id) onRemove()
  }

  return (
    <div className="lan-table">
      <svg
        ref={svgRef} viewBox={`0 0 ${width} ${height}`} role="group" aria-label="Network drawing" className={mode === 'cable' ? 'cabling' : ''}
        onPointerMove={dragTo} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
        onDragOver={event => { if (event.dataTransfer.types.includes(DRAG_TYPE)) event.preventDefault() }}
        onDrop={event => { event.preventDefault(); onDrop(event.dataTransfer.getData(DRAG_TYPE), toDrawing(event)) }}
      >
        <rect className="lan-floor" width={width} height={height} onPointerDown={() => { if (mode === 'select') onSelect(null, false) }} />
        {cables.map(item => {
          const [a, b] = [item.a, item.b].map(end => devices.find(device => device.id === end))
          if (!a || !b) return null
          const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
          const lamp = (from: Point, to: Point) => <circle className="lan-lamp" cx={from.x + ((to.x - from.x) / length) * Math.min(46, length / 3)} cy={from.y + ((to.y - from.y) / length) * Math.min(46, length / 3)} r="4" />
          return (
            <g key={item.id} className={`lan-cable ${selected === item.id ? 'selected' : ''} ${item.lit ? 'lit' : ''}`} role="button" tabIndex={0} aria-label={item.label} onClick={() => { if (mode === 'select') onSelect(item.id, false) }} onKeyDown={event => onKey(event, item.id)}>
              <path className="lan-reach" d={`M${a.x} ${a.y}L${b.x} ${b.y}`} /><path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} />{lamp(a, b)}{lamp(b, a)}
            </g>
          )
        })}
        {devices.map(item => (
          <g
            key={item.id} className={`lan-device ${item.mark ? `tone-${item.mark.tone}` : ''} ${selected === item.id ? 'selected' : ''} ${cableFrom === item.id ? 'from' : ''}`} transform={`translate(${item.x} ${item.y})`} role="button" tabIndex={0}
            aria-pressed={selected === item.id} aria-label={item.label}
            onPointerDown={event => grab(event, item)} onClick={() => { if (mode === 'cable') onConnect(item.id) }} onKeyDown={event => onKey(event, item.id, item)}
          >
            <circle className="lan-halo" r="42" /><DeviceShape shape={item.shape} />
            <text y="40">{item.name}</text>
            {item.lines.length > 0 && <text className="lan-ip" y="54">{item.lines.map((line, i) => <tspan x="0" dy={i * 13} key={i}>{line}</tspan>)}</text>}
            {item.mark && <text className="lan-mark" y="-36">{item.mark.text}</text>}
          </g>
        ))}
        {children}
      </svg>
    </div>
  )
}
