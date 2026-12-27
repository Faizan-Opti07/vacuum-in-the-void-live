import { Binary, Gauge, KeyRound } from 'lucide-react'
import { useEffect, useRef, type CSSProperties } from 'react'
import { DeviceShape } from '@/shared/network/NetworkDrawing'
import { gates, journeyOf, lineOf, wayIn, wayOut, type EngineStatus, type Gate, type Part, type Plan, type Point, type Trip } from './trip'

export type Station = 'balancer' | Part
export const gateIcons = { limiter: Gauge, token: KeyRound, bloom: Binary }
const gateNames: Record<Gate, string> = { limiter: 'Limit', token: 'Token', bloom: 'Bloom' }

/** One request on its way. The real one took milliseconds and is over: this shows its way slowly. */
function Traveller({ trip, plan, onDone }: { trip: Trip; plan: Plan; onDone: (id: number) => void }) {
  const ref = useRef<SVGGElement>(null)
  const journey = journeyOf(trip, plan)
  useEffect(() => {
    if (!journey) { onDone(trip.id); return }
    const { frames, end } = journey
    const animation = ref.current!.animate(frames.map(({ x, y, t }) => ({ transform: `translate(${x}px, ${y}px)`, offset: t / end })), { duration: end, fill: 'both' })
    const timer = window.setTimeout(() => onDone(trip.id), end + 500)
    return () => { animation.cancel(); window.clearTimeout(timer) }
    // A request is drawn once, from its start.
  }, [])
  if (!journey) return null
  const bad = trip.status !== 200
  return (
    <>
      {journey.marks.map(({ x, y, t, ok }, i) => (
        <g key={i} className={`engine-mark ${ok ? 'ok' : 'stop'}`} style={{ '--at': `${t}ms` } as CSSProperties}>
          <circle cx={x} cy={y} r="20" />
          {!ok && <path d={`M${x - 7} ${y - 7}l14 14m0-14l-14 14`} />}
        </g>
      ))}
      <g ref={ref} className={`engine-dot ${bad ? 'bad' : ''}`} style={{ '--turn': `${journey.turn}ms` } as CSSProperties}><circle r="11" /><circle r="5.5" /></g>
    </>
  )
}

interface Props { plan: Plan; copies: EngineStatus['copies']; redis: boolean; shown: Trip | null; moving: Trip[]; station: Station; onStation: (station: Station) => void; onArrived: (id: number) => void }

export function EngineDrawing({ plan, copies, redis, shown, moving, station, onStation, onArrived }: Props) {
  const route = shown && journeyOf(shown, plan)
  const isUp = (port: number) => copies.find(copy => copy.port === port)?.up !== false
  const pick = (id: Station) => ({ className: `engine-pick ${station === id ? 'open' : ''}`, onClick: () => onStation(id) })
  const name = (point: Point, text: string, below: number, small?: string) => <text x={point.x} y={point.y + below}>{text}{small && <tspan className="small" x={point.x} dy="15">{small}</tspan>}</text>
  return (
    <svg className="engine-drawing" viewBox={`0 0 ${plan.width} ${plan.height}`} role="img" aria-label={`Your request goes to the load balancer, then to one of ${plan.lanes.length} server copies. There it passes the rate limiter, the token check and the Bloom filter. Redis and PostgreSQL are asked only when needed.`}>
      <g className="engine-cables">
        <path d={lineOf([plan.you, plan.balancer])} />
        {plan.lanes.map(lane => <g key={lane.port} className={isUp(lane.port) ? '' : 'off'}>
          <path d={lineOf([plan.balancer, ...wayIn(plan, lane), lane.from])} /><path d={lineOf([lane.from, lane.to])} />
          <path d={lineOf([lane.to, ...wayOut(plan, lane, plan.cache), plan.cache])} /><path d={lineOf([lane.to, ...wayOut(plan, lane, plan.database), plan.database])} />
        </g>)}
      </g>
      {plan.lanes.map(lane => <g key={lane.port} className={`engine-lane ${isUp(lane.port) ? '' : 'off'}`}><rect x={lane.box.x} y={lane.box.y} width={lane.box.w} height={lane.box.h} rx="12" /><path className="engine-inside-line" d={lineOf([lane.from, lane.to])} /></g>)}
      {route && <path className={`engine-route ${shown.status === 200 ? '' : 'bad'}`} d={lineOf(route.route)} />}
      {plan.lanes.map(lane => {
        const up = isUp(lane.port)
        return (
          <g key={lane.port} className={`engine-lane ${up ? '' : 'off'}`}>
            <g className="engine-pick" onClick={() => onStation('balancer')} transform={`translate(${lane.server.x} ${lane.server.y}) scale(.78)`}><rect className="engine-hit" x="-34" y="-38" width="68" height="86" /><DeviceShape shape="server" /></g>
            {name(lane.server, String(lane.port), 33, up ? undefined : 'off')}
            {gates.map(gate => {
              const { x, y } = lane.gate[gate]
              const Icon = gateIcons[gate]
              return <g key={gate} {...pick(gate)}><circle className="engine-gate" cx={x} cy={y} r="19" /><Icon x={x - 9} y={y - 9} width={18} height={18} />{!plan.narrow && <text className="small" x={x} y={y + 34}>{gateNames[gate]}</text>}</g>
            })}
          </g>
        )
      })}
      <g className="engine-you" transform={`translate(${plan.you.x} ${plan.you.y})`}><DeviceShape shape="laptop" /></g>
      {plan.narrow ? <text className="aside" x={plan.you.x + 42} y={plan.you.y + 6}>You</text> : name(plan.you, 'You', 42)}
      <g {...pick('balancer')}><g className="engine-balancer" transform={`translate(${plan.balancer.x} ${plan.balancer.y})`}><rect className="engine-hit" x="-46" y="-28" width="92" height="80" /><DeviceShape shape="switch" /></g>
        {plan.narrow ? <text className="aside" x={plan.balancer.x + 46} y={plan.balancer.y + 6}>Load balancer</text> : name(plan.balancer, 'Load balancer', 36)}</g>
      <g {...pick('cache')}><g className={`engine-redis ${redis ? '' : 'off'}`} transform={`translate(${plan.cache.x} ${plan.cache.y})`}><rect className="engine-hit" x="-40" y="-34" width="80" height="90" /><DeviceShape shape="database" /></g>{name(plan.cache, redis ? 'Redis' : 'Memory', 42, redis ? 'cache and counts' : 'Redis is not running')}</g>
      <g {...pick('database')}><g className="engine-postgres" transform={`translate(${plan.database.x} ${plan.database.y})`}><rect className="engine-hit" x="-40" y="-34" width="80" height="90" /><DeviceShape shape="database" /></g>{name(plan.database, 'PostgreSQL', 42, 'accounts')}</g>
      <g className="engine-traffic">{moving.map(trip => <Traveller key={trip.id} trip={trip} plan={plan} onDone={onArrived} />)}</g>
    </svg>
  )
}
