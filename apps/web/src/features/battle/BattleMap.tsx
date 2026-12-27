import { DoorOpen, Fingerprint, Mail, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, type Ref } from 'react'
import { DeviceShape } from '@/shared/network/NetworkDrawing'
import { prefersStill } from '@/shared/motion/prefersStill'
import { cuttable, links, machines, targetOf, VALUE, type Battle, type LinkId, type Machine, type Outcome, type Place } from './rules'
import { placeNames } from './words'

interface Point { x: number; y: number }
interface Layout { width: number; height: number; at: Record<Place, Point> }
const wide: Layout = { width: 880, height: 420, at: { net: { x: 88, y: 200 }, web: { x: 330, y: 92 }, pc: { x: 330, y: 298 }, db: { x: 690, y: 92 }, files: { x: 690, y: 298 } } }
const tall: Layout = { width: 360, height: 470, at: { net: { x: 180, y: 44 }, web: { x: 90, y: 168 }, pc: { x: 270, y: 168 }, db: { x: 90, y: 354 }, files: { x: 270, y: 354 } } }
const shapes = { web: 'server', pc: 'pc', files: 'server', db: 'database' } as const
const ends = Object.entries(links) as Array<[LinkId, [Place, Place]]>
const lineOf = (points: Point[]) => points.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
/** How long an attack is on its way. The rest of the round follows after it. */
export const TRAVEL_MS = 750

/** The way the stolen data takes from a machine back to the internet, through machines Red holds. */
function wayBack(state: Battle, from: Machine): Place[] | null {
  const queue: Place[][] = [[from]]
  const seen = new Set<Place>([from])
  for (const way of queue) {
    const here = way[way.length - 1]
    if (here === 'net') return way
    for (const [id, pair] of ends) {
      const next = pair.find(place => place !== here)!
      if (!pair.includes(here) || seen.has(next) || state.cut.includes(id) || (next !== 'net' && !state.held[next])) continue
      seen.add(next)
      queue.push([...way, next])
    }
  }
  return null
}

/** Red's move on its way to the machine, and what became of it. Give every round its own key. */
function Attack({ outcome, at }: { outcome: Outcome; at: Record<Place, Point> }) {
  const ref = useRef<SVGGElement>(null)
  const target = targetOf(outcome.red)
  const from = at[outcome.way?.from ?? target ?? 'net']
  const to = at[target ?? 'net']
  const travels = outcome.way !== null
  useEffect(() => {
    if (!travels || prefersStill()) return
    const animation = ref.current!.animate([from, to].map(({ x, y }) => ({ transform: `translate(${x}px, ${y}px)` })), { duration: TRAVEL_MS, easing: 'cubic-bezier(.5, 0, .7, 1)', fill: 'both' })
    return () => animation.cancel()
    // One round is shown once, from its start.
  }, [])
  if (!target) return null
  const good = outcome.result === 'done'
  return (
    <>
      {travels && <g ref={ref} className="battle-dot"><circle r="12" /><circle r="5" /></g>}
      <g className={`battle-hit ${good ? '' : 'stopped'}`} transform={`translate(${to.x} ${to.y})`}><circle r="44" />{!good && <path d="M-9-9 9 9M9-9-9 9" />}</g>
    </>
  )
}

interface Props {
  ref?: Ref<SVGSVGElement>
  state: Battle
  /** The round that is happening right now. */
  moving: Outcome | null
  narrow: boolean
  selected: Machine | null
  /** Null when nothing can be chosen. */
  onSelect: ((at: Machine | null) => void) | null
}

export function BattleMap({ ref, state, moving, narrow, selected, onSelect }: Props) {
  const { width, height, at } = narrow ? tall : wide
  const { blue } = moving ?? { blue: null }
  const guarded = blue && ('at' in blue ? at[blue.at] : 'link' in blue ? middle(at[links[blue.link][0]], at[links[blue.link][1]]) : null)
  const held = machines.filter(machine => state.held[machine])
  return (
    <svg ref={ref} className="battle-map" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`The network. ${held.length ? `Red holds: ${held.map(machine => placeNames[machine]).join(', ')}.` : 'Red holds no machine.'}`}>
      {ends.map(([id, [a, b]]) => <path key={id} className={`battle-link ${state.cut.includes(id) ? 'closed' : ''} ${id === 'net-pc' ? 'mail' : ''}`} d={lineOf([at[a], at[b]])} />)}
      {held.map(machine => { const way = wayBack(state, machine); return way && <path key={machine} className="battle-leak" d={lineOf(way.map(place => at[place]))} /> })}
      {ends.map(([id, [a, b]]) => {
        const closed = state.cut.includes(id)
        const { x, y } = middle(at[a], at[b])
        return (
          <g key={id} className={`battle-sign ${closed ? 'closed' : ''}`}>
            {id === 'net-pc' && <><circle cx={x} cy={y} r="14" /><Mail x={x - 8} y={y - 8} width={16} height={16} /></>}
            {closed && <><circle cx={x} cy={y} r="12" /><path d={`M${x - 5} ${y - 5}l10 10m0-10-10 10`} /></>}
            {!closed && onSelect && cuttable.includes(id) && <path className="battle-near" d={lineOf([at[a], at[b]])} onClick={() => onSelect(null)} />}
          </g>
        )
      })}
      <g className="battle-net" transform={`translate(${at.net.x} ${at.net.y})`}>
        <path d="M-29 17a15 15 0 0 1-1-30 21 21 0 0 1 40-7 16 16 0 0 1 18 37z" />
        <text y="38">{placeNames.net}</text>
      </g>
      {machines.map(machine => {
        const inside = state.held[machine]
        const { x, y } = at[machine]
        return (
          <g key={machine} className={`battle-machine ${inside ? 'held' : ''} ${selected === machine ? 'on' : ''} ${onSelect ? 'pick' : ''}`} transform={`translate(${x} ${y})`} onClick={() => onSelect?.(machine)}>
            <rect className="battle-area" x="-70" y="-50" width="140" height="124" rx="14" />
            <DeviceShape shape={shapes[machine]} />
            <text y="46">{placeNames[machine]}</text>
            <text className="battle-gb" y="63">{inside ? `−${VALUE[machine]} GB a round` : `${VALUE[machine]} GB a round`}</text>
            {inside === 2 && <g className="battle-badge door" transform="translate(-48 -28)"><title>Back door</title><circle r="13" /><DoorOpen x={-8} y={-8} width={16} height={16} /></g>}
            {state.patched.includes(machine) && <g className="battle-badge" transform="translate(48 -28)"><title>Updates installed</title><circle r="13" /><ShieldCheck x={-8} y={-8} width={16} height={16} /></g>}
            {state.mfa.includes(machine) && <g className="battle-badge" transform="translate(48 4)"><title>Second factor needed</title><circle r="13" /><Fingerprint x={-8} y={-8} width={16} height={16} /></g>}
          </g>
        )
      })}
      {moving && <g className="battle-round" key={moving.round}>
        {guarded && <circle className="battle-guard" cx={guarded.x} cy={guarded.y} r={blue && 'link' in blue ? 20 : 54} />}
        <Attack outcome={moving} at={at} />
      </g>}
    </svg>
  )
}
