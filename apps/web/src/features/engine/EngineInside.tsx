import { Database, Network, Power, Zap } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { gateIcons, type Station } from './EngineDrawing'
import { decode, median, msText, type EngineStatus, type Part, type Step, type TokenKind, type Trip } from './trip'

export const stations: Array<{ id: Station; name: string; icon: typeof Zap }> = [
  { id: 'balancer', name: 'Load balancer', icon: Network },
  { id: 'limiter', name: 'Rate limiter', icon: gateIcons.limiter },
  { id: 'token', name: 'JWT', icon: gateIcons.token },
  { id: 'bloom', name: 'Bloom filter', icon: gateIcons.bloom },
  { id: 'cache', name: 'Redis', icon: Zap },
  { id: 'database', name: 'PostgreSQL', icon: Database },
]

interface Props {
  station: Station
  status: EngineStatus
  trips: Trip[]
  /** The request that was chosen in the list, or the last one. */
  shown: Trip | null
  token: string
  kind: TokenKind
  signedIn: boolean
  busy: boolean
  onStop: () => void
}

/** What one part of the server does, with the numbers of the requests that were really sent. */
export function EngineInside(props: Props) {
  const panels: Record<Station, (props: Props) => ReactNode> = { balancer: Balancer, limiter: Limiter, token: Token, bloom: Bloom, cache: Cache, database: Accounts }
  const Panel = panels[props.station]
  return <Panel {...props} />
}
const stepOf = (trip: Trip | null, part: Part): Step | undefined => trip?.steps.find(step => step.part === part)
const all = (trips: Trip[], part: Part) => trips.flatMap(trip => trip.steps.filter(step => step.part === part))

function Balancer({ status, trips, signedIn, busy, onStop }: Props) {
  const most = Math.max(1, ...status.copies.map(copy => trips.filter(trip => trip.copy === copy.port).length))
  const several = status.copies.length > 1
  return (
    <>
      <p>{several ? `${status.copies.length} copies of the same server are running. The balancer gives every request to the next one, so none of them has to do all the work.` : 'Only one server is running, so there is nothing to share.'}</p>
      <ul className="engine-copies">
        {status.copies.map(copy => {
          const own = trips.filter(trip => trip.copy === copy.port)
          return <li key={copy.port} className={copy.up ? '' : 'off'}><b>{copy.port}</b><span className="engine-bar"><i style={{ width: `${own.length / most * 100}%` }} /></span><span>{own.length} {own.length === 1 ? 'request' : 'requests'}</span><small>{!copy.up ? 'off, starting again' : own.length ? `about ${msText(median(own.map(trip => trip.totalUs)))}` : 'running'}</small></li>
        })}
      </ul>
      {!several ? <p className="engine-how">To see several copies, start the backend with <code>npm run dev:balanced</code>.</p>
        : status.can_stop && (signedIn ? <><button type="button" className="button danger-soft" disabled={busy || status.copies.some(copy => !copy.up)} onClick={onStop}><Power size={15} />Switch off a copy</button><p className="engine-how">It stops as if it had crashed and starts again by itself. Send requests in the meantime: none should be lost.</p></>
          : <p className="engine-how"><Link to="/login" state={{ from: '/engine' }}>Sign in</Link> to switch off a copy and see that no request is lost.</p>)}
    </>
  )
}

function Limiter({ status, trips }: Props) {
  // The newest answer tells how many are left, until the 15 seconds are over.
  const newest = trips.find(trip => stepOf(trip, 'limiter'))
  const step = stepOf(newest ?? null, 'limiter')
  const [now, setNow] = useState(() => Date.now())
  const ends = newest && step ? newest.at + newest.ms + (step.reset_ms ?? 0) : 0
  const running = ends > now
  useEffect(() => { if (!ends || ends < Date.now()) return; setNow(Date.now()); const timer = window.setInterval(() => setNow(Date.now()), 250); return () => window.clearInterval(timer) }, [ends])
  // Answers can arrive in another order than they were counted: the lowest number is the true one.
  const left = running ? Math.min(...trips.filter(trip => trip.at >= ends - status.limit.seconds * 1000 - 500).flatMap(trip => stepOf(trip, 'limiter')?.left ?? [])) : status.limit.requests
  const refused = trips.filter(trip => trip.status === 429).length
  return (
    <>
      <p>{status.limit.requests} requests in {status.limit.seconds} seconds from one address, then the server answers <b>429 Too Many Requests</b> without doing any work. The sign-in form has a stricter limit of 10 a minute, which stops password guessing.</p>
      <div className="engine-slots" role="img" aria-label={`${left} of ${status.limit.requests} requests left`}>{Array.from({ length: status.limit.requests }, (_, i) => <i key={i} className={i < left ? '' : 'used'} />)}</div>
      <p className="engine-fact"><b>{left} left</b>{running ? ` · full again in ${Math.ceil((ends - now) / 1000)} s` : ''}{refused > 0 && ` · ${refused} refused so far`}</p>
      <p className="engine-how">{status.redis ? 'The count is kept in Redis, so all copies count together. Going to another copy does not help an attacker.' : 'Redis is not running, so every copy counts for itself.'}</p>
    </>
  )
}

function Token({ token, kind, shown }: Props) {
  const [head, body, signature] = token.split('.')
  const step = stepOf(shown, 'token')
  const json = (part: string) => JSON.stringify(decode(part), null, 1).replaceAll('\n', '')
  return (
    <>
      <p>Your browser shows this token with every request. The last part is a signature that only the server can make. This one is made for this page and opens no account.</p>
      <p className="engine-token"><span className="one">{head}</span>.<span className="two">{body}</span>.<span className="three">{signature || '(no signature)'}</span></p>
      <dl className="engine-parts">
        <div className="one"><dt>Header</dt><dd><code>{json(head)}</code></dd></div>
        <div className={`two ${kind === 'valid' ? '' : 'changed'}`}><dt>Content</dt><dd><code>{json(body)}</code></dd></div>
        <div className={`three ${kind === 'unsigned' ? 'changed' : ''}`}><dt>Signature</dt><dd>{kind === 'valid' ? 'fits the content' : kind === 'admin' ? 'was made for the old content' : 'was cut off'}</dd></div>
      </dl>
      <p className="engine-how">{!step ? 'Choose a changed token above and send it.' : step.ok ? `The last token was accepted. The role inside is “${step.role}”.` : 'The last token was refused, so this request got no further.'}</p>
    </>
  )
}

function Bloom({ status, shown }: Props) {
  const step = stepOf(shown, 'bloom')
  const { bits, hashes, items } = status.bloom
  return (
    <>
      <p>A row of {bits.toLocaleString('en')} bits. Every name that signs up sets {hashes} of them to 1. If one of its bits is still 0, a name was never here, and the database does not have to be asked.</p>
      {step?.positions && step.bits ? (
        <>
          <svg className="engine-strip" viewBox="0 0 600 46" role="img" aria-label={`${step.bits.filter(Boolean).length} of ${hashes} bits are 1`}>
            <rect y="17" width="600" height="12" rx="6" />
            {step.positions.map((position, i) => <g key={i} className={step.bits![i] ? 'set' : ''}><path d={`M${8 + position / bits * 584} 6v34`} /><circle cx={8 + position / bits * 584} cy="23" r="6.5" /></g>)}
          </svg>
          <ol className="engine-bits">{step.positions.map((position, i) => <li key={i} className={step.bits![i] ? 'set' : ''}><span>{position.toLocaleString('en')}</span><b>{step.bits![i]}</b></li>)}</ol>
          <p className="engine-fact"><b>{step.maybe ? 'Maybe taken' : 'Certainly free'}</b> · “{shown!.name}”</p>
        </>
      ) : <p className="engine-fact">Send a request to see its {hashes} bits.</p>}
      <p className="engine-how">About {items.toLocaleString('en')} names and emails are inside. It needs {Math.round(bits / 8 / 1024)} KB for 100,000 of them, and is wrong about 1 time in 100, but only by saying “maybe”.</p>
    </>
  )
}

function Cache({ status, trips }: Props) {
  const asked = all(trips, 'cache')
  const hits = asked.filter(step => step.hit)
  return (
    <>
      <p>{status.redis ? 'Redis keeps things in memory that all copies need: the counts of the rate limiter, the bits of the Bloom filter and answers that somebody asked for a moment ago.' : 'Redis is not running. Every copy uses its own memory instead, and the website works on.'}</p>
      <Pair a={['Known from a moment ago', hits]} b={['Not known, PostgreSQL asked', all(trips, 'database')]} />
      <p className="engine-how">An answer is kept for {status.cache_seconds} seconds. Send the same known name twice to see it.{!status.redis && <> Start Redis with <code>npm run redis</code>, then the backend again.</>}</p>
    </>
  )
}

function Accounts({ trips }: Props) {
  const asked = all(trips, 'database')
  const reached = trips.filter(trip => trip.status === 200).length
  return (
    <>
      <p>All accounts, progress and certificates are here. It is the safest place and also the slowest, so every part before it tries to spare it work.</p>
      <p className="engine-big"><b>{asked.length}</b> of {reached} {reached === 1 ? 'answer' : 'answers'} needed PostgreSQL</p>
      <p className="engine-how">{reached - asked.length > 0 ? `The Bloom filter and the cache answered the other ${reached - asked.length}.` : 'Send a few requests to compare.'}{asked.length > 0 && ` One question takes about ${msText(median(asked.map(step => step.us)))}.`}</p>
    </>
  )
}

function Pair({ a, b }: Record<'a' | 'b', [string, Step[]]>) {
  const times = [a, b].map(([, steps]) => median(steps.map(step => step.us)))
  const most = Math.max(...times, 1)
  return <ul className="engine-copies engine-pair">{[a, b].map(([name, steps], i) => <li key={name}><b>{name}</b><span className="engine-bar"><i style={{ width: `${times[i] / most * 100}%` }} /></span><span>{steps.length ? `about ${msText(times[i])}` : 'not yet'}</span><small>{steps.length}×</small></li>)}</ul>
}
