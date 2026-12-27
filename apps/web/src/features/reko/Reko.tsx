import { ArrowRight, Pause, Play, SendHorizontal, X } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { computeStats, labTasksDone, loadLabProgress } from '@/features/progress/progressStore'
import { labs } from '@/features/labs/catalog/labs'
import { answer, suggestions, type Answer } from './answers'
import { HEIGHT, PACE, WIDTH, type RekoMood } from './raccoon'
import { RekoFigure } from './RekoFigure'
import { closeReko, letRekoWalk, takeQuestion, toggleReko, useReko } from './rekoState'

const WAVE_MS = 2200

/** The server's AI answer, or null when it is off, busy or unreachable. */
async function askAi(question: string): Promise<string | null> {
  try {
    const response = await fetch('/api/reko', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }) })
    if (!response.ok) return null
    const body = await response.json() as { data?: { answer?: string } }
    return body.data?.answer ?? null
  } catch {
    return null
  }
}
const rests: RekoMood[] = ['look', 'sniff', 'look', 'sit', 'sniff']
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** REKo walks along the bottom of the window. Click him to ask something. */
export function Reko() {
  const { shown, walks, open } = useReko()
  return <>{shown && <Walker open={open} walks={walks} />}{open && <Chat />}</>
}

function Walker({ open, walks }: { open: boolean; walks: boolean }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [step, setStep] = useState({ x: 24, seconds: 0, right: true, mood: (walks ? 'look' : 'sit') as RekoMood })
  const [held, setHeld] = useState(false)
  const greeting = open || held

  // Walk somewhere, rest, walk on. He waves when someone comes near, and sits when he is told to stay.
  useEffect(() => {
    if (still()) return
    let timer = 0
    const here = () => ref.current ? new DOMMatrix(getComputedStyle(ref.current).transform).m41 : 0
    const halt = (mood: RekoMood) => setStep(old => ({ ...old, x: here(), seconds: 0, mood }))
    if (greeting) {
      halt('wave')
      timer = window.setTimeout(() => halt('sit'), WAVE_MS)
      return () => window.clearTimeout(timer)
    }
    if (!walks) { halt('sit'); return }
    const rest = () => { setStep(old => ({ ...old, seconds: 0, mood: rests[Math.floor(Math.random() * rests.length)] })); timer = window.setTimeout(walk, 1600 + Math.random() * 2600) }
    const walk = () => {
      const most = Math.max(0, document.documentElement.clientWidth - WIDTH - 8)
      const from = Math.min(here(), most)
      const distance = 90 + Math.random() * 340
      const right = from + distance > most ? false : from - distance < 8 ? true : Math.random() < 0.5
      const x = Math.max(8, Math.min(most, from + (right ? distance : -distance)))
      const seconds = Math.abs(x - from) / PACE
      setStep({ x, seconds, right: x >= from, mood: 'walk' })
      timer = window.setTimeout(rest, seconds * 1000)
    }
    const resized = () => { window.clearTimeout(timer); walk() }
    timer = window.setTimeout(walk, 700)
    window.addEventListener('resize', resized)
    return () => { window.clearTimeout(timer); window.removeEventListener('resize', resized) }
  }, [greeting, walks])

  return (
    <button
      ref={ref} type="button" className="reko" aria-expanded={open} aria-controls="reko-chat" aria-label="Ask REKo, the raccoon"
      style={{ width: WIDTH, height: HEIGHT, transform: `translateX(${step.x}px)`, transitionDuration: `${step.seconds}s` }}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setHeld(true) }} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)} onClick={toggleReko}
    >
      {held && !open && <span className="reko-hello">Ask REKo</span>}
      <span className={step.right ? 'reko-turn' : 'reko-turn left'}><RekoFigure mood={step.mood} /></span>
    </button>
  )
}

interface Message extends Answer { from: 'you' | 'reko' }

function Chat() {
  const { shown, walks, asked } = useReko()
  const { pathname } = useLocation()
  const [messages, setMessages] = useState<Message[]>([{ from: 'reko', text: 'Hey, I am REKo! Ask me what a word means, or ask for a hint while you are in a lab.' }])
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { closeReko(); document.querySelector<HTMLElement>('.reko')?.focus() } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }) }, [messages])

  function ask(question: string) {
    if (!question.trim()) return
    const order = question.trim().toLowerCase()
    const stay = /^(reko )?(stop|stay|sit|ruk|ruko|ruk ja|ruk jao|baith|baith jao)( walking| moving)?[.!]?$/.test(order)
    if (stay || /^(reko )?(walk|go|chal|chalo|chalte raho)( around)?[.!]?$/.test(order)) {
      letRekoWalk(!stay)
      setMessages(current => [...current.slice(-40), { from: 'you', text: question.trim() }, { from: 'reko', text: stay ? 'Okay, I will sit here. Say “walk” when I may go again.' : 'Off I go!' }])
      setText('')
      return
    }
    const completed = Object.fromEntries(labs.filter(lab => labTasksDone(lab.slug)).map(lab => [lab.slug, loadLabProgress(lab.slug)!.completed]))
    const reply = answer(question, { path: pathname, completed, finished: computeStats().completedLabs.map(lab => lab.slug) })
    const message: Message = { ...reply, from: 'reko', text: reply.unknown ? 'Let me think…' : reply.text }
    setMessages(current => [...current.slice(-40), { from: 'you', text: question.trim() }, message])
    setText('')
    if (reply.unknown) void askAi(question.trim()).then(found => setMessages(current => current.map(item => item === message ? { from: 'reko', text: found ?? reply.text } : item)))
  }

  // A question from the quick search
  const answerAsked = useEffectEvent(() => { const question = takeQuestion(); if (question) ask(question) })
  useEffect(() => { answerAsked() }, [asked])

  return (
    <section className="reko-chat" id="reko-chat" role="dialog" aria-label="Chat with REKo">
      <header><RekoFigure face /><div><b>REKo</b><small>ReKonanSenceee, your guide</small></div>{shown && <button type="button" className="round-button" title={walks ? 'Stop walking' : 'Walk around'} aria-label={walks ? 'Make REKo stop walking' : 'Let REKo walk around'} onClick={() => letRekoWalk(!walks)}>{walks ? <Pause size={16} /> : <Play size={16} />}</button>}<button type="button" className="round-button" aria-label="Close chat" onClick={closeReko}><X size={16} /></button></header>
      <div className="reko-log" ref={logRef} role="log" tabIndex={0} aria-label="Conversation">
        {messages.map((message, i) => <div className={message.from === 'you' ? 'you' : 'answer'} key={i}><p>{message.text}</p>{message.to && message.label && <Link to={message.to}>{message.label}<ArrowRight size={14} /></Link>}</div>)}
      </div>
      <div className="reko-chips">{suggestions(pathname).map(item => <button type="button" key={item} onClick={() => ask(item)}>{item}</button>)}</div>
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); ask(text) }}><input ref={inputRef} value={text} maxLength={160} aria-label="Your question" placeholder="What is phishing?" autoComplete="off" onChange={event => setText(event.target.value)} /><button type="submit" aria-label="Send" disabled={!text.trim()}><SendHorizontal size={17} /></button></form>
    </section>
  )
}
