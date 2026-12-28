import {
  ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, CircleStop, Clock3, Download, Flag, GraduationCap, LayoutPanelLeft, Lightbulb, Lock,
  MonitorPlay, Play, RefreshCw, RotateCcw, Scale, Server, ShieldCheck, Sparkles, SquareTerminal, Trophy,
} from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { PledgeGate } from '@/features/ethics/Pledge'
import { isOffensive } from '@/features/ethics/pledge'
import { loadLabProgress, saveLabProgress, subscribeProgress } from '@/features/progress/progressStore'
import { labTasks } from '@/features/labs/catalog/labTasks'
import { findLab, isCheckpointAnswer, labs, type Lab } from '@/features/labs/catalog/labs'
import { photoOf, photoUrl } from '@/features/labs/photos'
import { LabShell } from '@/features/labs/terminal/LabShell'
import { createPack } from '@/features/labs/terminal/packs'
import { packShell } from '@/features/labs/terminal/shell'
import type { WorkspaceProps } from '@/features/labs/workspaces/types'
import { TARGET_IP } from '@/features/labs/scenarios/target'
import { TeamPanel } from '@/features/team/TeamPanel'
import { TeamProvider, useTeam } from '@/features/team/TeamProvider'
import { useSharedActions } from '@/features/team/useShared'
import { Burst } from '@/shared/motion/Burst'
import { CountUp } from '@/shared/motion/CountUp'
import './labs.css'

// Each screen loads when its room opens.
const load = <K extends string>(name: K, from: () => Promise<Record<K, ComponentType<WorkspaceProps>>>) => lazy(() => from().then(module => ({ default: module[name] })))
const CloudWorkspace = load('CloudWorkspace', () => import('@/features/labs/workspaces/CloudWorkspace'))
const CryptoWorkspace = load('CryptoWorkspace', () => import('@/features/labs/workspaces/CryptoWorkspace'))
const FirewallWorkspace = load('FirewallWorkspace', () => import('@/features/labs/workspaces/FirewallWorkspace'))
const ForensicsWorkspace = load('ForensicsWorkspace', () => import('@/features/labs/workspaces/ForensicsWorkspace'))
const LanWorkspace = load('LanWorkspace', () => import('@/features/labs/workspaces/LanWorkspace'))
const MalwareWorkspace = load('MalwareWorkspace', () => import('@/features/labs/workspaces/MalwareWorkspace'))
const NetworkWorkspace = load('NetworkWorkspace', () => import('@/features/labs/workspaces/NetworkWorkspace'))
const PhishingWorkspace = load('PhishingWorkspace', () => import('@/features/labs/workspaces/PhishingWorkspace'))
const SecureCodeWorkspace = load('SecureCodeWorkspace', () => import('@/features/labs/workspaces/SecureCodeWorkspace'))
const SocWorkspace = load('SocWorkspace', () => import('@/features/labs/workspaces/SocWorkspace'))
const TargetWorkspace = load('TargetWorkspace', () => import('@/features/labs/workspaces/TargetWorkspace'))
const TerminalWorkspace = load('TerminalWorkspace', () => import('@/features/labs/workspaces/TerminalWorkspace'))
const WebWorkspace = load('WebWorkspace', () => import('@/features/labs/workspaces/WebWorkspace'))

type MachineStatus = 'stopped' | 'starting' | 'running' | 'expired'
interface RoomTask { title: string; description: string; hint?: string; shell?: string; why?: string; event?: string; kind: 'intro' | 'hands-on' | 'question' }

const visualLabels: Record<string, string> = {
  web: 'Request workbench', soc: 'SIEM console', forensics: 'Evidence explorer', netpath: 'Visual designer', cloud: 'Cloud console', malware: 'Analysis tools',
}

/** Labs whose own screen is shared in a team room. In the others each learner has a copy, and finished tasks are shared. */
const sharedScreens: string[] = ['terminal', 'netpath', 'lan', 'target', 'firewall']
const INTRO = '@intro'

const SESSION_SECONDS = 3600
/** Related tutorials for the room. A search instead of one fixed video, so the link never goes dead. */
const videoLink = (lab: Lab) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${lab.title} ${lab.category} cybersecurity tutorial`)}`
const BOOT_TIME = 1700
const bootLines = ['Creating an isolated machine', 'Connecting it to 10.10.24.0/24', 'Starting services', 'Blocking all outside traffic']

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0')
  const remaining = (seconds % 60).toString().padStart(2, '0')
  return `${minutes}:${remaining}`
}

function RoomWorkspace(props: WorkspaceProps) {
  return <Suspense fallback={<div className="workspace-offline" role="status">Loading the workspace…</div>}><Screen {...props} /></Suspense>
}

function Screen(props: WorkspaceProps) {
  switch (props.lab.workspace) {
    case 'terminal': return <TerminalWorkspace {...props} />
    case 'soc': return <SocWorkspace {...props} />
    case 'forensics': return <ForensicsWorkspace {...props} />
    case 'netpath': return <NetworkWorkspace {...props} />
    case 'lan': return <LanWorkspace {...props} />
    case 'target': return <TargetWorkspace {...props} />
    case 'firewall': return <FirewallWorkspace {...props} />
    case 'cloud': return <CloudWorkspace {...props} />
    case 'malware': return <MalwareWorkspace {...props} />
    case 'phishing': return <PhishingWorkspace {...props} />
    case 'crypto': return <CryptoWorkspace {...props} />
    case 'code': return <SecureCodeWorkspace {...props} />
    default: return <WebWorkspace {...props} />
  }
}

function nextLabFor(lab: Lab) {
  const sameTrack = labs.filter(item => item.category === lab.category && item.slug !== lab.slug)
  const index = labs.indexOf(lab)
  return sameTrack.find(item => labs.indexOf(item) > index) ?? sameTrack[0] ?? labs[(index + 1) % labs.length]
}

function notesFile(lab: Lab, tasks: RoomTask[]) {
  const body = [
    `${lab.title}`,
    `${lab.subtitle}`,
    '',
    'Objectives',
    ...lab.objectives.map(item => `- ${item}`),
    '',
    'Tasks',
    ...tasks.map((task, index) => `${index + 1}. ${task.title}\n   ${task.description}`),
    '',
    'Notes',
    '-',
  ].join('\n')
  return `data:text/plain;charset=utf-8,${encodeURIComponent(body)}`
}

export function LabRoomPage() {
  const { labSlug } = useParams()
  const lab = findLab(labSlug)
  // Remount the room when the slug changes so all state starts fresh.
  if (!lab) return <main className="page room-not-found"><h1>Lab not found</h1><p>This room does not exist or has moved.</p><Link className="button primary" to="/practice">Back to labs</Link></main>
  const room = <TeamProvider key={lab.slug} lab={lab.slug}><LabRoom lab={lab} /></TeamProvider>
  return isOffensive(lab) ? <PledgeGate>{room}</PledgeGate> : room
}

function LabRoom({ lab }: { lab: Lab }) {
  const tasks = useMemo<RoomTask[]>(() => [
    { kind: 'intro', title: 'Room introduction', description: `Goal: ${lab.subtitle} Everything happens inside an isolated simulation, so experiment freely. Tasks complete automatically when you do the work in the workspace.` },
    ...labTasks[lab.slug].map(task => ({ kind: 'hands-on' as const, title: task.title, description: task.instruction, hint: task.hint, shell: task.shell, why: task.why, event: task.event })),
    { kind: 'question', title: 'Knowledge check', description: lab.checkpoint.question, hint: lab.checkpoint.hint },
  ], [lab])
  const lastIndex = tasks.length - 1
  const { user } = useAuth()
  const { session: team, state: teamState } = useTeam()
  const mate = teamState?.members.find(item => item.id !== team?.me)

  const stored = useMemo(() => loadLabProgress(lab.slug), [lab.slug])
  const [completed, setCompleted] = useState<Set<number>>(() => new Set(stored?.completed ?? []))
  const completedRef = useRef(completed)
  const [currentTask, setCurrentTask] = useState(() => {
    const firstOpen = tasks.findIndex((_, index) => !(stored?.completed ?? []).includes(index))
    return firstOpen === -1 ? lastIndex : firstOpen
  })
  const [machineStatus, setMachineStatus] = useState<MachineStatus>('stopped')
  const [seconds, setSeconds] = useState(SESSION_SECONDS)
  const [answer, setAnswer] = useState('')
  const [answerState, setAnswerState] = useState<'idle' | 'correct' | 'wrong'>(stored?.answered ? 'correct' : 'idle')
  const [attempts, setAttempts] = useState(0)
  const [toast, setToast] = useState<string | null>(null)
  const startTimerRef = useRef<number | null>(null)
  const toastTimerRef = useRef<number | null>(null)
  const [earned, setEarned] = useState(stored?.earned ?? false)
  /** Set when the last task was finished just now, not when a finished room is reopened. */
  const [celebrate, setCelebrate] = useState(false)
  // Bumped on replay/reset: remounts the workspaces and rebuilds the terminal, so solved steps can be solved again.
  const [run, setRun] = useState(0)
  const hasTerminal = useMemo(() => createPack(lab) !== null, [lab])
  const [view, setView] = useState<'visual' | 'terminal'>('visual')

  const handsOnDone = tasks.every((task, index) => task.kind !== 'hands-on' || completed.has(index))
  const allDone = completed.size === tasks.length
  const progress = Math.round((completed.size / tasks.length) * 100)
  const task = tasks[currentTask]
  const needsMachine = lab.machine
  const workspaceOnline = !needsMachine || machineStatus === 'running'
  const nextLab = nextLabFor(lab)

  useEffect(() => { document.title = `${lab.title} · Practice · Vacuum in the Void` }, [lab.title])

  useEffect(() => {
    if (!completed.size && !earned) return // Just looking around is not progress.
    saveLabProgress(lab.slug, { completed: [...completed].sort(), answered: answerState === 'correct', earned: earned || completed.size === tasks.length })
  }, [lab.slug, completed, answerState, earned, tasks.length])

  // Work done on another device or tab can arrive while this room is open.
  useEffect(() => subscribeProgress(() => {
    const entry = loadLabProgress(lab.slug)
    if (!entry) return
    if (entry.earned) setEarned(true)
    if (entry.answered) setAnswerState('correct')
    if (entry.completed.every(index => completedRef.current.has(index))) return
    completedRef.current = new Set([...completedRef.current, ...entry.completed])
    setCompleted(completedRef.current)
  }), [lab.slug])

  useEffect(() => {
    if (machineStatus !== 'running' || team) return // a shared machine runs as long as the room
    const timer = window.setInterval(() => setSeconds(value => {
      if (value <= 1) { setMachineStatus('expired'); return 0 }
      return value - 1
    }), 1000)
    return () => window.clearInterval(timer)
  }, [machineStatus, team])

  useEffect(() => () => {
    if (startTimerRef.current) window.clearTimeout(startTimerRef.current)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
  }, [])

  const showToast = useCallback((text: string) => {
    setToast(text)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200)
  }, [])

  const markDone = useCallback((indexes: number[]) => {
    const fresh = indexes.filter(index => !completedRef.current.has(index))
    if (!fresh.length) return
    const next = new Set(completedRef.current)
    fresh.forEach(index => next.add(index))
    completedRef.current = next
    setCompleted(next)
    if (next.size === tasks.length) setCelebrate(true)
    setCurrentTask(current => {
      if (!fresh.includes(current)) return current
      const upcoming = tasks.findIndex((_, index) => index > current && !next.has(index))
      return upcoming === -1 ? current : upcoming
    })
    showToast(`Task complete · ${tasks[fresh[0]].title}`)
  }, [tasks, showToast])

  const emit = useCallback((event: string) => {
    const hits = tasks.flatMap((item, index) => item.kind === 'hands-on' && item.event === event ? [index] : [])
    if (hits.length) markDone(hits)
  }, [tasks, markDone])

  function bootMachine() {
    setMachineStatus('starting')
    startTimerRef.current = window.setTimeout(() => { setMachineStatus('running'); setSeconds(SESSION_SECONDS) }, BOOT_TIME)
  }

  function haltMachine() {
    if (startTimerRef.current) window.clearTimeout(startTimerRef.current)
    setMachineStatus('stopped')
  }

  // Entering or leaving a team room, or starting it again, gives everybody a fresh lab. Tasks stay done unless it starts again.
  // This has to come before the shared actions below, which then bring the lab up to date.
  const place = `${team?.room ?? 'alone'}/${teamState?.run ?? 0}`
  const lastPlace = useRef(place)
  useLayoutEffect(() => {
    if (lastPlace.current === place) return
    const again = lastPlace.current.split('/')[0] === place.split('/')[0]
    lastPlace.current = place
    if (again) clearRoom(true); else haltMachine()
  }, [place])

  const share = useSharedActions('room', ({ event, machine }, { live }) => {
    if (event === INTRO) markDone([0])
    else if (typeof event === 'string') emit(event)
    if (machine === 'stop') haltMachine()
    if (machine === 'start') { if (live) bootMachine(); else setMachineStatus('running') }
  })
  const startMachine = () => share({ machine: 'start' })
  const stopMachine = () => share({ machine: 'stop' })
  /** For screens that are not shared: the teammate only hears about it when a task is finished. */
  const announce = useCallback((event: string) => { if (tasks.some((item, index) => item.event === event && !completedRef.current.has(index))) share({ event }) }, [tasks, share])
  useEffect(() => { team?.lookAt(currentTask, view) }, [team, mate?.online, currentTask, view])

  function submitAnswer(event: FormEvent) {
    event.preventDefault()
    if (!handsOnDone) return
    const isCorrect = isCheckpointAnswer(lab.checkpoint, answer)
    setAttempts(value => value + 1)
    setAnswerState(isCorrect ? 'correct' : 'wrong')
    if (isCorrect) markDone([lastIndex])
  }

  /** Replay keeps the XP and award already earned; a reset wipes them. */
  function restartRoom(keepEarned: boolean) {
    if (team) void team.restart(); else clearRoom(keepEarned)
  }
  function clearRoom(keepEarned: boolean) {
    completedRef.current = new Set()
    saveLabProgress(lab.slug, { completed: [], answered: false, earned: keepEarned })
    setEarned(keepEarned)
    setCelebrate(false)
    setRun(value => value + 1)
    setView('visual')
    setCompleted(new Set())
    setCurrentTask(0)
    setAnswer('')
    setAnswerState('idle')
    setAttempts(0)
    haltMachine()
  }

  return (
    <main className="lab-room-page">
      <header className="room-header" style={{ '--photo': `url(${photoUrl(photoOf(lab))})` } as CSSProperties}>
        <Link to="/practice" className="room-back"><ArrowLeft size={16} />All labs</Link>
        <div><span className={`difficulty difficulty-${lab.difficulty.toLowerCase()}`}>{lab.difficulty}</span><h1>{lab.title}</h1><p>{lab.subtitle}</p></div>
        <div className="room-header-meta"><span><Clock3 size={15} />{lab.duration} min</span><span><Flag size={15} />+{lab.xp} XP</span><div className="room-progress" role="progressbar" aria-label="Room progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><div className="progress"><i style={{ width: `${progress}%` }} /></div><b>{progress}%</b></div></div>
      </header>

      <div className="room-layout">
        <aside className="room-tasks" aria-label="Tasks">
          <header><h2>Tasks</h2><span>{completed.size}/{tasks.length}</span></header>
          {tasks.map((item, index) => {
            const locked = item.kind === 'question' && !handsOnDone
            return (
              <button type="button" aria-current={currentTask === index ? 'step' : undefined} className={`${currentTask === index ? 'active' : ''} ${completed.has(index) ? 'done' : ''}`} onClick={() => setCurrentTask(index)} key={item.title}>
                <span>{completed.has(index) ? <Check size={13} /> : locked ? <Lock size={12} /> : index + 1}</span>
                <div><b>{item.title}</b><small>{item.kind === 'intro' ? 'Overview' : item.kind === 'question' ? 'Question' : 'Hands-on'}</small></div>
                <ChevronRight size={15} />
              </button>
            )
          })}
        </aside>

        <section className="room-main">
          {allDone && (
            <article className="room-complete panel" aria-live="polite">
              {celebrate && <Burst />}
              <Trophy size={30} />
              <div><span className="eyebrow">ROOM COMPLETE</span><h2>+{celebrate ? <CountUp value={lab.xp} /> : lab.xp} XP earned</h2><p>You finished every task in {lab.title}. {user ? 'Your progress is saved to your account.' : 'Your progress is saved in this browser.'}</p></div>
              <div className="ws-actions"><Link className="button primary" to={`/practice/${nextLab.slug}`}>Next: {nextLab.title}<ArrowRight size={15} /></Link><button type="button" className="button secondary" onClick={() => restartRoom(true)}><RotateCcw size={14} />Replay</button></div>
            </article>
          )}

          <article className="task-brief panel">
            <div>
              <span className="eyebrow">TASK {currentTask + 1} OF {tasks.length}{completed.has(currentTask) ? ' · DONE' : ''}</span>
              <h2>{task.title}</h2>
              <p>{task.description}</p>
              {task.kind === 'hands-on' && !completed.has(currentTask) && <p className="task-auto"><Sparkles size={14} />Completes automatically when you do it{hasTerminal ? ' in the visual workspace or the terminal' : lab.workspace === 'terminal' ? ' in the terminal below' : ' in the workspace below'}.</p>}
              {task.kind === 'hands-on' && completed.has(currentTask) && task.why && <p className="task-why"><GraduationCap size={15} /><span><b>Why this matters:</b> {task.why}</span></p>}
              {task.kind === 'hands-on' && task.hint && (
                <details>
                  <summary><Lightbulb size={15} />Show hint</summary>
                  {hasTerminal ? <div className="hint-pair"><p><b>{visualLabels[lab.workspace]}:</b> {task.hint}</p>{task.shell && <p><b>Terminal:</b> <code>{task.shell}</code></p>}</div> : <p>{task.hint}</p>}
                </details>
              )}
            </div>
            {task.kind === 'intro' && <button type="button" className="button primary" onClick={() => share({ event: INTRO })} disabled={completed.has(0)}>{completed.has(0) ? <>Started <Check size={15} /></> : <>Start room <ArrowRight size={15} /></>}</button>}
          </article>

          {team && !sharedScreens.includes(lab.workspace) && (!hasTerminal || view === 'visual') && <p className="team-own-copy">On this screen each of you has your own copy. Finished tasks count for both.{hasTerminal && ' To work on one machine together, use the Terminal tab.'}</p>}
          <div className="workspace-shell" key={`${run}/${place}`}>
            {workspaceOnline ? (hasTerminal ? (
              <>
                <div className="workspace-switch" role="tablist" aria-label="Workspace view">
                  <button type="button" role="tab" aria-selected={view === 'visual'} className={view === 'visual' ? 'active' : ''} onClick={() => setView('visual')}><LayoutPanelLeft size={15} />{visualLabels[lab.workspace]}</button>
                  <button type="button" role="tab" aria-selected={view === 'terminal'} className={view === 'terminal' ? 'active' : ''} onClick={() => setView('terminal')}><SquareTerminal size={15} />Terminal</button>
                  <span>Solve tasks in either view</span>
                </div>
                {/* Both stay mounted so switching tabs never loses work. */}
                <div hidden={view !== 'visual'}><RoomWorkspace lab={lab} emit={sharedScreens.includes(lab.workspace) ? emit : announce} /></div>
                <div hidden={view !== 'terminal'}><LabShell create={() => packShell(createPack(lab)!)} emit={emit} /></div>
              </>
            ) : <RoomWorkspace lab={lab} emit={sharedScreens.includes(lab.workspace) ? emit : announce} />) : (
              <div className="workspace-offline">
                <MonitorPlay size={36} />
                <h3>{machineStatus === 'expired' ? 'Session expired' : machineStatus === 'starting' ? 'Booting your private machine…' : 'Machine offline'}</h3>
                {machineStatus === 'starting' ? <ul className="boot-log">{bootLines.map((line, index) => <li key={line} style={{ animationDelay: `${(index * BOOT_TIME) / 4.6}ms` }}><Check size={13} />{line}</li>)}</ul> : <p>This room needs its target machine. Start it to connect the workspace.</p>}
                <button type="button" className="button primary" disabled={machineStatus === 'starting'} onClick={startMachine}><Play size={14} fill="currentColor" />{machineStatus === 'starting' ? 'Starting…' : 'Start machine'}</button>
              </div>
            )}
          </div>

          {currentTask === lastIndex && (
            <form className="checkpoint panel" onSubmit={submitAnswer}>
              <div><h2>Answer the checkpoint</h2><p>{lab.checkpoint.question}</p></div>
              {!handsOnDone && <p className="answer-locked"><Lock size={14} />Finish the hands-on tasks to unlock this question.</p>}
              <label htmlFor="room-answer">Your answer</label>
              <div className="checkpoint-answer">
                <input id="room-answer" value={answer} disabled={!handsOnDone || answerState === 'correct'} onChange={event => { setAnswer(event.target.value); setAnswerState('idle') }} autoComplete="off" />
                <button className="button primary" type="submit" disabled={!handsOnDone || answerState === 'correct' || !answer.trim()}>Submit</button>
              </div>
              {answerState === 'correct' && <p className="answer-correct" role="status"><Check size={15} />Correct. Task completed.</p>}
              {answerState === 'wrong' && <p className="answer-wrong" role="alert">Not quite{attempts >= 2 ? `. The answer starts with “${lab.checkpoint.answer.slice(0, 1)}”` : '. Review the task or use the hint'}.</p>}
              <details><summary><Lightbulb size={15} />Show hint</summary><p>{lab.checkpoint.hint}</p></details>
            </form>
          )}
        </section>

        <aside className="room-sidebar">
          <TeamPanel tasks={tasks.map(item => item.title)} />
          <section className="machine-card panel">
            <header><div><Server size={19} /><h2>{needsMachine ? 'Lab machine' : 'Lab workspace'}</h2></div><span className={`machine-state ${needsMachine ? machineStatus : 'running'}`}>{needsMachine ? machineStatus : 'ready'}</span></header>
            {needsMachine ? (machineStatus === 'running' ? (
              <div className="machine-running">
                <span>Address of the machine</span><code>{lab.workspace === 'target' ? TARGET_IP : lab.workspace === 'firewall' ? '10.0.0.1' : '10.10.24.18'}</code>
                {team ? <span>Runs as long as the team room is open</span> : <><span>Time remaining</span><b className={seconds < 300 ? 'danger-text' : ''}>{formatTime(seconds)}</b></>}
                <div>{!team && <button type="button" className="button secondary" onClick={() => setSeconds(value => Math.min(value + 1800, SESSION_SECONDS * 2))}><RefreshCw size={14} />+30 min</button>}<button type="button" className="button machine-stop" onClick={stopMachine}><CircleStop size={14} />Terminate</button></div>
              </div>
            ) : (
              <div className="machine-stopped"><MonitorPlay size={38} /><p>{machineStatus === 'starting' ? 'Preparing your private instance…' : 'Deploy an isolated training machine for this room.'}</p><button type="button" className="button primary full" disabled={machineStatus === 'starting'} onClick={startMachine}><Play size={14} fill="currentColor" />{machineStatus === 'starting' ? 'Starting…' : 'Start machine'}</button></div>
            )) : <div className="machine-stopped"><ShieldCheck size={38} /><p>This room uses browser-based evidence. No machine is required.</p><span className="workspace-ready"><Check size={14} />Ready</span></div>}
          </section>
          <section className="room-info panel"><h2>Room information</h2><div><span>Category</span><b>{lab.category}</b></div><div><span>Difficulty</span><b>{lab.difficulty}</b></div><div><span>Environment</span><b>{mate ? `Shared with ${mate.name}` : 'Private simulation'}</b></div></section>
          <section className="room-info panel"><h2>Objectives</h2><ul className="objective-list">{lab.objectives.map((objective, index) => <li key={objective} className={completed.has(index + 1) ? 'done' : ''}>{completed.has(index + 1) ? <Check size={13} /> : <i />}{objective}</li>)}</ul></section>
          {isOffensive(lab) && <section className="room-legal panel"><Scale size={18} aria-hidden="true" /><p>These techniques are for systems you own or have written permission to test. <Link to="/ethics">Read the rules</Link></p></section>}
          <section className="room-files panel"><h2>Room files</h2><Link to={`/practice/${lab.slug}/guide`} target="vitv-guide"><BookOpen size={15} /><span>Lab guide<small>Try first, then look</small></span></Link><a href={videoLink(lab)} target="_blank" rel="noopener noreferrer"><MonitorPlay size={15} /><span>Watch a video<small>Related tutorials on YouTube</small></span></a><a href={notesFile(lab, tasks)} download={`${lab.slug}-notes.txt`}><Download size={15} /><span>{lab.slug}-notes.txt<small>Task sheet</small></span></a><button type="button" className="link-danger" disabled={team !== null} title={team ? 'Leave the team room first' : undefined} onClick={() => { if (window.confirm(`Reset ${lab.title}? This removes your progress and any XP from this room.`)) restartRoom(false) }}><RotateCcw size={14} />Reset progress</button></section>
        </aside>
      </div>

      {toast && <div className="room-toast" role="status"><Check size={15} />{toast}</div>}
    </main>
  )
}
