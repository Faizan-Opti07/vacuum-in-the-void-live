/* One request through the server: how it is sent, what came back, and which way it goes in the drawing. No page code here. */

export type Part = 'limiter' | 'token' | 'bloom' | 'cache' | 'database'
export type Reason = 'missing' | 'unsigned' | 'changed' | 'expired' | 'broken'
/** What the server writes down at every part. `us` is the time it took, in millionths of a second. */
export interface Step {
  part: Part
  us: number
  ok: boolean
  // limiter
  limit?: number
  left?: number
  reset_ms?: number
  /** The count, or the remembered answer, is in Redis and the same for every copy. */
  shared?: boolean
  // token
  role?: string
  reason?: Reason
  // bloom
  maybe?: boolean
  positions?: number[]
  bits?: number[]
  // cache
  hit?: boolean
}
export interface Trip {
  id: number
  name: string
  /** 0 when nothing answered. */
  status: number
  copy: number | null
  /** Seen from the browser, there and back. */
  ms: number
  totalUs: number
  steps: Step[]
  taken: boolean
  at: number
}
export interface EngineStatus {
  copies: Array<{ port: number; up: boolean }>
  can_stop: boolean
  redis: boolean
  limit: { requests: number; seconds: number }
  cache_seconds: number
  bloom: { bits: number; hashes: number; items: number }
}

/* ---- The token ---- */
export type TokenKind = 'valid' | 'admin' | 'unsigned'
const encode = (value: unknown) => btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
export const decode = (part: string) => JSON.parse(atob(part.replaceAll('-', '+').replaceAll('_', '/'))) as Record<string, unknown>
/** What somebody would try who wants to be an admin. */
export function disguise(token: string, kind: TokenKind) {
  if (kind === 'valid') return token
  const [head, body, signature] = token.split('.')
  const admin = encode({ ...decode(body), role: 'admin' })
  return kind === 'admin' ? `${head}.${admin}.${signature}` : `${encode({ alg: 'none', typ: 'JWT' })}.${admin}.`
}

/** With `forget` the server first throws away the answer it remembers, so that PostgreSQL has to be asked again. */
export async function sendTrip(name: string, token: string, forget = false): Promise<Omit<Trip, 'id'>> {
  const began = performance.now()
  const trip = { name, status: 0, copy: null as number | null, ms: 0, totalUs: 0, steps: [] as Step[], taken: false, at: Date.now() }
  try {
    const response = await fetch(`/api/engine/trip?name=${encodeURIComponent(name)}${forget ? '&forget=1' : ''}`, { headers: { Authorization: `Bearer ${token}` } })
    const answer = await response.json() as { data?: { copy: number; total_us: number; steps: Step[]; taken?: boolean } }
    return { ...trip, status: response.status, ms: performance.now() - began, copy: answer.data?.copy ?? null, totalUs: answer.data?.total_us ?? 0, steps: answer.data?.steps ?? [], taken: answer.data?.taken ?? false }
  } catch { return { ...trip, ms: performance.now() - began } }
}

const reasons: Record<Reason, string> = {
  changed: 'Somebody changed the token, so the signature does not fit any more.',
  unsigned: 'The token has no signature, so anybody could have written it.',
  missing: 'There was no token.', expired: 'The token is too old.', broken: 'This is not a real token.',
}
/** What happened, in plain words. */
export function explain(trip: Trip) {
  const copy = trip.copy ? `Copy ${trip.copy}` : 'The server'
  const step = (part: Part) => trip.steps.find(item => item.part === part)
  if (trip.status === 0 || trip.status === 502) return 'Nothing answered. Is the backend running?'
  if (trip.status === 429) return `${copy} stopped this request at the door: too many came from your address. It did no other work for it.`
  if (trip.status === 401) return `${copy} refused it. ${reasons[step('token')?.reason ?? 'broken']}`
  const bloom = step('bloom')
  if (!bloom) return 'The server could not answer this request.'
  if (!bloom.maybe) return `“${trip.name}” is certainly free, because ${bloom.bits?.filter(bit => !bit).length ?? 1} of its ${bloom.bits?.length ?? 7} bits in the Bloom filter are 0. PostgreSQL was not asked.`
  const answer = trip.taken ? 'the name is taken' : 'the name is free, so the Bloom filter was careful for nothing'
  return step('cache')?.hit ? `The Bloom filter says “maybe taken”. The answer was still in the cache: ${answer}. PostgreSQL was not asked.` : `The Bloom filter says “maybe taken” and the cache did not know, so PostgreSQL was asked: ${answer}.`
}

/* ---- The drawing ---- */
export interface Point { x: number; y: number }
export type Gate = 'limiter' | 'token' | 'bloom'
export const gates: Gate[] = ['limiter', 'token', 'bloom']
export interface Lane { port: number; box: { x: number; y: number; w: number; h: number }; server: Point; gate: Record<Gate, Point>; from: Point; to: Point }
export interface Plan { width: number; height: number; narrow: boolean; you: Point; balancer: Point; first: number; second: number; lanes: Lane[]; cache: Point; database: Point }

/** Where everything stands. On a phone the drawing runs from top to bottom instead of from left to right. */
export function planFor(ports: number[], narrow: boolean): Plan {
  const shown = ports.slice(0, 4)
  const lane = (port: number, i: number): Lane => {
    const place = i - (shown.length - 1) / 2
    if (narrow) {
      const gap = shown.length > 3 ? 97 : 124
      const x = 200 + place * gap
      return { port, box: { x: x - gap / 2 + 6, y: 214, w: gap - 12, h: 300 }, server: { x, y: 254 }, gate: { limiter: { x, y: 340 }, token: { x, y: 408 }, bloom: { x, y: 476 } }, from: { x, y: 214 }, to: { x, y: 514 } }
    }
    const gap = shown.length > 3 ? 88 : 108
    const y = 172 + place * gap
    return { port, box: { x: 292, y: y - gap / 2 + 6, w: 404, h: gap - 12 }, server: { x: 344, y: y - 8 }, gate: { limiter: { x: 446, y }, token: { x: 546, y }, bloom: { x: 646, y } }, from: { x: 292, y }, to: { x: 696, y } }
  }
  return narrow
    ? { width: 400, height: 660, narrow, you: { x: 200, y: 40 }, balancer: { x: 200, y: 134 }, first: 190, second: 540, lanes: shown.map(lane), cache: { x: 110, y: 596 }, database: { x: 290, y: 596 } }
    : { width: 1000, height: shown.length > 3 ? 372 : 344, narrow, you: { x: 58, y: 172 }, balancer: { x: 178, y: 172 }, first: 254, second: 742, lanes: shown.map(lane), cache: { x: 890, y: 82 }, database: { x: 890, y: 246 } }
}

/** From the balancer to a lane, and from a lane to the stores: always straight along the cables. */
export const wayIn = (plan: Plan, lane: Lane): Point[] => plan.narrow ? [{ x: plan.balancer.x, y: plan.first }, { x: lane.from.x, y: plan.first }] : [{ x: plan.first, y: plan.balancer.y }, { x: plan.first, y: lane.from.y }]
export const wayOut = (plan: Plan, lane: Lane, store: Point): Point[] => plan.narrow ? [{ x: lane.to.x, y: plan.second }, { x: store.x, y: plan.second }] : [{ x: plan.second, y: lane.to.y }, { x: plan.second, y: store.y }]

export interface Journey {
  /** Where the request is at which moment, in milliseconds. */
  frames: Array<Point & { t: number }>
  marks: Array<Point & { t: number; ok: boolean }>
  /** When it turns back with the answer. */
  turn: number
  end: number
  /** The way there, for the coloured line. */
  route: Point[]
}
const SPEED = 0.62 // units of the drawing per millisecond
const LOOK = 110 // time at every part

/** The way of one request through the drawing. It ends where the server stopped it, and the answer comes back the same way. */
export function journeyOf(trip: Pick<Trip, 'copy' | 'steps'>, plan: Plan): Journey | null {
  const lane = plan.lanes.find(item => item.port === trip.copy)
  if (!lane) return null
  const stops: Array<Point & { ok?: boolean }> = [plan.you, plan.balancer, ...wayIn(plan, lane), lane.from]
  let here: Point = lane.from
  for (const step of trip.steps) {
    if (step.part === 'cache' || step.part === 'database') {
      const store = plan[step.part]
      if (step.part === 'cache') stops.push(lane.to, ...wayOut(plan, lane, store))
      else { const [, corner] = wayOut(plan, lane, plan.cache); const [, next] = wayOut(plan, lane, store); stops.push(corner, next) }
      here = store
    } else here = lane.gate[step.part]
    stops.push({ ...here, ok: step.ok })
  }
  const frames: Journey['frames'] = []
  const marks: Journey['marks'] = []
  let t = 0
  let last: Point = stops[0]
  const go = (to: Point, speed: number) => { t += Math.hypot(to.x - last.x, to.y - last.y) / speed; frames.push({ x: to.x, y: to.y, t }); last = to }
  for (const stop of stops) {
    go(stop, SPEED)
    if (stop.ok === undefined) continue
    marks.push({ x: stop.x, y: stop.y, t, ok: stop.ok })
    t += LOOK
    frames.push({ x: stop.x, y: stop.y, t })
  }
  const turn = t
  // Straight home: a look at the cache on the way to the database is not repeated.
  const store = trip.steps.at(-1)?.part
  const home = store === 'cache' || store === 'database' ? [...wayOut(plan, lane, plan[store]).reverse(), lane.to] : []
  for (const point of [...home, lane.from, ...wayIn(plan, lane).reverse(), plan.balancer, plan.you]) go(point, SPEED * 1.9)
  return { frames, marks, turn, end: t, route: stops.map(({ x, y }) => ({ x, y })) }
}
export const lineOf = (points: Point[]) => points.map((point, i) => `${i ? 'L' : 'M'}${point.x} ${point.y}`).join('')

/** The middle value, which one slow request cannot spoil. */
export function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0
}
export const msText = (us: number) => us >= 100000 ? `${Math.round(us / 1000)} ms` : `${(us / 1000).toFixed(us >= 10000 ? 1 : 2)} ms`
