import { ArrowLeft, Check, Download, Eye, ExternalLink, Lightbulb, Lock, PencilLine, TriangleAlert } from 'lucide-react'
import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { PledgeGate } from '@/features/ethics/Pledge'
import { isOffensive } from '@/features/ethics/pledge'
import { labTasks, type LabTask } from '@/features/labs/catalog/labTasks'
import { findLab, type Lab } from '@/features/labs/catalog/labs'
import { LabArt } from '@/features/labs/LabArt'
import { photoOf, photoUrl } from '@/features/labs/photos'
import { useProgressStats, loadLabProgress } from '@/features/progress/progressStore'
import { guides, type GuideTask } from './guides'
import { Flow, PictureView } from './parts'
import { playGuide, type SolvedTask } from './play'
import { hasTried } from './tried'
import { useGuideNotes } from './useGuideNotes'
import '@/features/labs/labCard.css'
import '@/features/labs/labs.css'
import './guide.css'

export const guidePdf = (slug: string) => `/guides/${slug}.pdf`

export function LabGuidePage() {
  const { labSlug } = useParams()
  const lab = findLab(labSlug)
  if (!lab) return <main className="page room-not-found"><h1>Guide not found</h1><p>There is no lab with this name.</p><Link className="button primary" to="/guides">All guides</Link></main>
  const guide = <Guide key={lab.slug} lab={lab} />
  return isOffensive(lab) ? <PledgeGate>{guide}</PledgeGate> : guide
}

function Guide({ lab }: { lab: Lab }) {
  const { user } = useAuth()
  const guide = guides[lab.slug]
  const solved = useMemo(() => playGuide(lab.slug), [lab.slug])
  useProgressStats() // Draws again when a task is finished in the lab, also in another tab.
  const done = loadLabProgress(lab.slug)?.completed ?? []
  const { notes, change } = useGuideNotes(lab.slug)
  const finished = [1, 2, 3].filter(index => done.includes(index)).length

  useEffect(() => { document.title = `Guide: ${lab.title} · Vacuum in the Void` }, [lab.title])

  return (
    <main className={`page guide-page lab-tone-${lab.tone}`}>
      <header className="guide-head" style={{ '--photo': `url(${photoUrl(photoOf(lab))})` } as CSSProperties}>
        <div>
          <Link to="/guides" className="guide-back"><ArrowLeft size={15} />All guides</Link>
          <h1>{lab.title}</h1>
          <p>{guide.idea}</p>
          <div className="guide-actions">
            <a className="button primary" href={`/practice/${lab.slug}`} target="vitv-lab">Open the lab<ExternalLink size={15} /></a>
            <a className="button secondary" href={guidePdf(lab.slug)} download={`${lab.slug}-guide.pdf`}><Download size={15} />PDF guide</a>
          </div>
        </div>
        <LabArt slug={lab.slug} />
      </header>

      <section aria-labelledby="guide-flow"><h2 id="guide-flow">The way through</h2><Flow steps={guide.flow} /></section>

      <section aria-labelledby="guide-words"><h2 id="guide-words">Three words you will need</h2><p className="guide-sub">Do you know them already? Say it in your head, then turn the card.</p>
        <div className="guide-words">{guide.words.map(([word, meaning]) => <WordCard key={word} word={word} meaning={meaning} />)}</div>
      </section>

      <section aria-labelledby="guide-tasks">
        <div className="guide-tasks-head"><h2 id="guide-tasks">The three tasks</h2><span>{finished} of 3 solved in the lab</span></div>
        <p className="guide-sub">Try each one in the lab first. Write one sentence about what you tried, and the guide opens step by step.</p>
        {guide.tasks.map((task, index) => (
          <TaskCard key={index} number={index + 1} task={task} lab={labTasks[lab.slug][index]} solved={solved[index]} done={done.includes(index + 1)}
            note={notes.tried[index]} nudge={notes.nudge[index]} answer={notes.answer[index]}
            onNote={value => change('tried', index, value)} onNudge={() => change('nudge', index, true)} onAnswer={() => change('answer', index, true)} />
        ))}
      </section>

      <section className="guide-trap"><TriangleAlert size={22} aria-hidden="true" /><div><h2>A common trap</h2><p>{guide.trap}</p></div></section>
      <section className="guide-last panel"><h2>The final question is yours</h2><p>{lab.checkpoint.question}</p><p className="guide-sub">{lab.checkpoint.hint} Answer it in the lab to earn {lab.xp} XP.</p></section>
    </main>
  )
}

function WordCard({ word, meaning }: { word: string; meaning: string }) {
  const [turned, setTurned] = useState(false)
  return (
    <button type="button" className={`guide-word ${turned ? 'turned' : ''}`} aria-expanded={turned} onClick={() => setTurned(value => !value)}>
      <span className="front" aria-hidden={turned}><b>{word}</b><small>Turn the card</small></span>
      <span className="back" aria-hidden={!turned}>{meaning}</span>
    </button>
  )
}

interface TaskCardProps {
  number: number; task: GuideTask; lab: LabTask; solved: SolvedTask; done: boolean
  note: string; nudge: boolean; answer: boolean
  onNote(value: string): void; onNudge(): void; onAnswer(): void
}

function TaskCard({ number, task, lab, solved, done, note, nudge, answer, onNote, onNudge, onAnswer }: TaskCardProps) {
  const id = useId()
  const tried = hasTried(note)
  const nudgeOpen = nudge || done
  const answerOpen = answer || done
  const steps = task.steps ?? (lab.shell ? [lab.hint] : [])
  return (
    <article className={`guide-task panel ${done ? 'done' : ''}`} aria-labelledby={`${id}-title`}>
      <header><i>{done ? <Check size={18} aria-label="Solved" /> : number}</i><div><h3 id={`${id}-title`}>{lab.title}</h3><p>{lab.instruction}</p></div></header>
      <p className="guide-think"><b>Think first</b>{task.think}</p>

      <label htmlFor={`${id}-note`}><PencilLine size={15} aria-hidden="true" />What did you try, and what happened?</label>
      <textarea id={`${id}-note`} rows={2} maxLength={600} value={note} onChange={event => onNote(event.target.value)} placeholder="For example: I used ls, but I only saw two folders" />

      {nudgeOpen
        ? <p className="guide-nudge"><Lightbulb size={17} aria-hidden="true" /><span>{task.nudge}</span></p>
        : <div className="guide-gate"><button type="button" className="button secondary" disabled={!tried} onClick={onNudge}>{tried ? <Lightbulb size={15} /> : <Lock size={15} />}Give me a nudge</button><span role="status">{tried ? 'Good. Here is a small push.' : 'Opens when you have written what you tried.'}</span></div>}

      {answerOpen
        ? <div className="guide-answer">
            {steps.length > 0 && <><h4>On the screen</h4>{steps.length === 1 ? <p>{steps[0]}</p> : <ol>{steps.map(step => <li key={step}>{step}</li>)}</ol>}</>}
            {task.run && <h4>In the terminal</h4>}
            <PictureView picture={solved.picture} />
            <p className="guide-look"><Eye size={17} aria-hidden="true" /><span>{task.look}</span></p>
            <p className="guide-why"><b>At work:</b> {lab.why}</p>
          </div>
        : nudgeOpen && <div className="guide-gate"><button type="button" className="button secondary" onClick={onAnswer}><Eye size={15} />Show the answer</button><span>Try once more with the nudge. It is worth it.</span></div>}
    </article>
  )
}
