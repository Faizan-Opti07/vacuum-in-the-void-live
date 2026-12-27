import { Play, Send, SkipForward, Square, Waves } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { DataNotice } from '@/features/auth/AccountNotice'
import { useAuth } from '@/features/auth/AuthProvider'
import { api, ApiError } from '@/shared/api'
import { prefersStill } from '@/shared/motion/prefersStill'
import { usePhone } from '@/shared/usePhone'
import { useServerData } from '@/shared/useServerData'
import { EngineDrawing, type Station } from './EngineDrawing'
import { EngineInside, stations } from './EngineInside'
import { disguise, explain, msText, planFor, sendTrip, type EngineStatus, type TokenKind, type Trip } from './trip'
import './engine.css'

const pause = (ms: number) => new Promise(done => { window.setTimeout(done, ms) })
const newName = () => `new_name_${Math.floor(1000 + Math.random() * 9000)}`
const kinds: Array<[TokenKind, string]> = [['valid', 'As issued'], ['admin', 'Role changed to admin'], ['unsigned', 'Signature removed']]
const KEEP = 400
const LIST = 40

export function EnginePage() {
  const [status, reload] = useServerData<EngineStatus>('/engine/status')
  const [token] = useServerData<{ token: string }>('/engine/token')
  return (
    <main className="page engine-page">
      {status.state === 'ready' && token.state === 'ready' ? <Engine status={status.data} issued={token.data.token} reload={reload} /> : (
        <><header className="page-heading"><div><h1>Engine room</h1><p>Send real requests and watch them travel through the server behind this website.</p></div></header>
          <DataNotice data={status.state !== 'ready' ? status : token as Exclude<typeof token, { state: 'ready' }>} what="an engine room" reload={reload} /></>
      )}
    </main>
  )
}

function summary(trips: Trip[]) {
  const by = new Map<number, number>()
  trips.forEach(trip => { if (trip.copy) by.set(trip.copy, (by.get(trip.copy) ?? 0) + 1) })
  const count = (status: number) => trips.filter(trip => trip.status === status).length
  const lost = trips.filter(trip => trip.status === 0 || trip.status >= 500).length
  const shared = [...by].sort(([a], [b]) => a - b).map(([port, n]) => `${port} took ${n}`).join(', ')
  return [`${trips.length} requests: ${shared}.`, count(429) > 0 && `${count(429)} were stopped with 429 because they were too many.`, count(401) > 0 && `${count(401)} were refused because of their token.`, lost ? `${lost} got no answer.` : 'None was lost.'].filter(Boolean).join(' ')
}

function Engine({ status, issued, reload }: { status: EngineStatus; issued: string; reload: () => void }) {
  const { user, token: session } = useAuth()
  const known = user?.username ?? 'demo_student'
  const narrow = usePhone()
  const [name, setName] = useState(known)
  const [kind, setKind] = useState<TokenKind>('valid')
  const [trips, setTrips] = useState<Trip[]>([])
  const [moving, setMoving] = useState<Trip[]>([])
  const [chosen, setChosen] = useState<number | null>(null)
  const [station, setStation] = useState<Station>('balancer')
  const [note, setNote] = useState('Send a request. It really goes to the server; the drawing then shows its way slowly.')
  const [busy, setBusy] = useState(false)
  const [tour, setTour] = useState<{ step: number; of: number; title: string } | null>(null)
  const ids = useRef(0)
  const alive = useRef(true)
  const skip = useRef<(() => void) | null>(null)
  const touring = useRef(false)
  /** When the rate limiter starts counting from zero again. */
  const latestLimit = useRef(0)
  useEffect(() => { alive.current = true; return () => { alive.current = false; touring.current = false; skip.current?.() } }, [])

  // While a copy starts again, ask every moment whether it is back.
  const allUp = status.copies.every(copy => copy.up)
  useEffect(() => {
    if (allUp) return
    const timer = window.setInterval(reload, 700)
    return () => window.clearInterval(timer)
  }, [allUp, reload])

  const ports = status.copies.map(copy => copy.port).join()
  const plan = useMemo(() => planFor(ports.split(',').map(Number), narrow), [ports, narrow])
  const shown = trips.find(trip => trip.id === chosen) ?? trips[0] ?? null

  /** Sends real requests, a moment apart, and shows each one as soon as its answer is there. */
  async function send(count: number, what: { name: string; kind: TokenKind; forget?: boolean }) {
    const ticket = disguise(issued, what.kind)
    setChosen(null)
    if (count > 1) setNote(`Sending ${count} requests…`)
    // A flood that begins at the end of the 15 seconds would be counted in two halves, and hardly anything would be stopped.
    const counted = count > status.limit.requests && latestLimit.current - Date.now()
    if (counted && counted > 0 && counted < 3000) await pause(counted + 60)
    const sent = await Promise.all(Array.from({ length: count }, async (_, i) => {
      await pause(i * 45)
      const trip: Trip = { ...await sendTrip(what.name, ticket, what.forget), id: ++ids.current }
      latestLimit.current = Date.now() + (trip.steps[0]?.reset_ms ?? 0)
      if (alive.current) {
        setTrips(list => [trip, ...list].slice(0, KEEP))
        if (!prefersStill()) setMoving(list => [...list, trip])
      }
      return trip
    }))
    if (alive.current) setNote(count === 1 ? explain(sent[0]) : summary(sent))
    return sent
  }
  async function run(work: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    try { await work() } catch (error) { setNote(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.') }
    if (alive.current) setBusy(false)
  }
  async function stopCopy() {
    const { port } = await api<{ port: number }>('/engine/stop-copy', { method: 'POST', token: session ?? undefined })
    await pause(260)
    reload()
    setNote(`Copy ${port} is off, as if it had crashed. Send requests now: the others take its work, and it starts again by itself.`)
    return port
  }

  async function playTour() {
    const canStop = status.can_stop && session !== null
    const steps: Array<{ title: string; station: Station; go: () => Promise<unknown> }> = [
      { title: 'A name nobody has', station: 'bloom', go: () => send(1, { name: newName(), kind: 'valid' }) },
      { title: 'A name that exists', station: 'database', go: () => send(1, { name: known, kind: 'valid', forget: true }) },
      { title: 'The same name again', station: 'cache', go: () => send(1, { name: known, kind: 'valid' }) },
      { title: 'A forged token', station: 'token', go: () => { setKind('admin'); return send(1, { name: known, kind: 'admin' }) } },
      { title: 'Twelve requests at once', station: 'balancer', go: () => { setKind('valid'); return send(12, { name: newName(), kind: 'valid' }) } },
      ...canStop ? [{ title: 'A copy crashes', station: 'balancer' as const, go: async () => { const port = await stopCopy(); const sent = await send(12, { name: newName(), kind: 'valid' }); setNote(`Copy ${port} is off. ${summary(sent)}`) } }] : [],
      { title: 'Somebody sends far too many', station: 'limiter', go: () => send(40, { name: newName(), kind: 'valid' }) },
    ]
    touring.current = true
    for (const [i, step] of steps.entries()) {
      if (!touring.current) break
      setTour({ step: i + 1, of: steps.length, title: step.title })
      setStation(step.station)
      await step.go()
      await Promise.race([pause(8500), new Promise<void>(done => { skip.current = done })])
    }
    touring.current = false
    if (alive.current) { setTour(null); setKind('valid') }
  }
  const stopTour = () => { touring.current = false; skip.current?.() }

  const submit = (event: FormEvent) => { event.preventDefault(); if (name.trim()) void run(() => send(1, { name: name.trim(), kind })) }
  const many = (count: number) => void run(() => send(count, { name: name.trim() || known, kind }))
  const slowest = Math.max(1, ...trips.slice(0, LIST).map(trip => trip.totalUs))
  const latest = trips[0]

  return (
    <>
      <header className="page-heading">
        <div><h1>Engine room</h1><p>Send real requests and watch them travel through the server behind this website.</p></div>
        {!tour && <button type="button" className="button primary" disabled={busy} onClick={() => void run(playTour)}><Play size={15} fill="currentColor" />Play the tour</button>}
      </header>

      <section className="panel engine-board" aria-label="Requests on their way">
        {tour ? (
          <div className="engine-tour"><span>{tour.step} of {tour.of}</span><h2>{tour.title}</h2><button type="button" className="button secondary" onClick={() => skip.current?.()}><SkipForward size={15} />{tour.step === tour.of ? 'Finish' : 'Next'}</button><button type="button" className="button secondary" onClick={stopTour}><Square size={13} />Stop</button></div>
        ) : (
          <form className="engine-controls" onSubmit={submit}>
            <div className="engine-name"><label htmlFor="engine-name">Is this username taken?</label><div><input id="engine-name" value={name} maxLength={40} autoComplete="off" spellCheck={false} onChange={event => setName(event.target.value)} /><button type="button" onClick={() => setName(newName())}>New name</button><button type="button" onClick={() => setName(known)}>Known name</button></div></div>
            <fieldset><legend>Token</legend><div>{kinds.map(([id, text]) => <label key={id} className={kind === id ? 'on' : ''}><input type="radio" name="token" className="visually-hidden" checked={kind === id} onChange={() => { setKind(id); setStation('token') }} />{text}</label>)}</div></fieldset>
            <div className="engine-send"><button type="submit" className="button primary" disabled={busy || !name.trim()}><Send size={15} />Send one</button><button type="button" className="button secondary" disabled={busy} onClick={() => many(12)}>Send 12</button><button type="button" className="button secondary" disabled={busy} onClick={() => many(40)}><Waves size={15} />Flood with 40</button></div>
          </form>
        )}
        <EngineDrawing plan={plan} copies={status.copies} redis={status.redis} shown={moving.length ? null : shown} moving={moving} station={station} onStation={setStation} onArrived={id => setMoving(list => list.filter(trip => trip.id !== id))} />
        <p className="engine-note" role="status">{note}{latest && note === explain(latest) && latest.totalUs > 0 && <small> The real trip took {msText(latest.totalUs)} in the server.</small>}</p>
      </section>

      <div className="engine-lower">
        <section className="panel engine-inside" aria-label="Look inside">
          <div className="engine-tabs" role="tablist" aria-label="Parts of the server">{stations.map(({ id, name: title, icon: Icon }) => <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={station === id} aria-controls="engine-part" onClick={() => setStation(id)}><Icon size={15} />{title}</button>)}</div>
          <div className="engine-part" id="engine-part" role="tabpanel" aria-labelledby={`tab-${station}`}><EngineInside station={station} status={status} trips={trips} shown={shown} token={disguise(issued, kind)} kind={kind} signedIn={session !== null} busy={busy} onStop={() => void run(stopCopy)} /></div>
        </section>

        <section className="panel engine-requests" aria-label="Requests">
          <h2>Requests{trips.length > 0 && <small>{trips.length === KEEP ? `the last ${KEEP}` : trips.length} sent</small>}</h2>
          {!trips.length ? <p className="engine-empty">Nothing sent yet.</p> : (
            <ul>{trips.slice(0, LIST).map(trip => (
              <li key={trip.id}><button type="button" aria-pressed={shown?.id === trip.id} onClick={() => { setChosen(trip.id); setNote(explain(trip)) }}>
                <span className={`engine-status ${trip.status === 200 ? 'ok' : 'bad'}`}>{trip.status || '—'}</span><span className="engine-who">{trip.name}</span><span>{trip.copy ?? '—'}</span><span>{trip.totalUs ? msText(trip.totalUs) : '—'}</span>
                <span className="engine-times" style={{ width: `${Math.max(3, trip.totalUs / slowest * 100)}%` }} title={trip.steps.map(step => `${step.part} ${msText(step.us)}`).join(' · ')}>{trip.steps.map(step => <i key={step.part} className={`part-${step.part}`} style={{ flexGrow: Math.max(step.us, 1) }} />)}</span>
              </button></li>
            ))}</ul>
          )}
          <p className="engine-legend"><span className="part-limiter">Limit</span><span className="part-token">Token</span><span className="part-bloom">Bloom</span><span className="part-cache">Redis</span><span className="part-database">PostgreSQL</span></p>
        </section>
      </div>
    </>
  )
}
