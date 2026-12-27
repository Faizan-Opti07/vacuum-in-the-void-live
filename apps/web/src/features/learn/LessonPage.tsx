import { ArrowLeft, ArrowRight, Check, Clock3, FlaskConical, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import xp from '@vacuum/shared/xp.json'
import { findLab } from '@/features/labs/catalog/labs'
import { lessonProgress, saveLessonProgress } from '@/features/progress/progressStore'
import { Burst } from '@/shared/motion/Burst'
import { CountUp } from '@/shared/motion/CountUp'
import { LessonDiagram } from './LessonDiagram'
import { findLesson, lessons, type Lesson } from './lessons'
import './learn.css'

export function LessonPage() {
  const { lessonId } = useParams()
  const lesson = findLesson(lessonId)
  if (!lesson) return <main className="page not-found"><h1>Lesson not found</h1><p>This lesson does not exist or has moved.</p><Link className="button primary" to="/learn">Back to the academy</Link></main>
  return <LessonPlayer key={lesson.id} lesson={lesson} />
}

function LessonPlayer({ lesson }: { lesson: Lesson }) {
  const last = lesson.steps.length // The quiz comes after the final step.
  const [saved] = useState(() => lessonProgress(lesson.id))
  const [index, setIndex] = useState(saved && !saved.done ? Math.min(saved.step, last) : 0)
  const [furthest, setFurthest] = useState(saved?.done ? last : saved?.step ?? 0)
  const [justPassed, setJustPassed] = useState(false)
  const [passed, setPassed] = useState(saved?.done ?? false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const inQuiz = index === last
  const lab = findLab(lesson.lab)!
  const next = lessons[lessons.indexOf(lesson) + 1]

  useEffect(() => { document.title = `${lesson.title} · Vacuum in the Void` }, [lesson.title])

  function go(target: number) {
    setIndex(target)
    setFurthest(value => Math.max(value, target))
    saveLessonProgress(lesson.id, target, false)
    // Keyboard and screen reader users continue at the new text, not at the button they pressed.
    requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }))
  }

  return (
    <main className="page lesson-page">
      <header className="lesson-header">
        <Link className="back-link" to="/learn"><ArrowLeft size={16} />Academy</Link>
        <div><h1>{lesson.title}</h1><p>{lesson.topics}</p></div>
        <span><Clock3 size={15} />{lesson.minutes} min · +{xp.lessons[lesson.id as keyof typeof xp.lessons]} XP</span>
      </header>
      <ol className="lesson-steps" aria-label="Lesson steps">
        {[...lesson.steps.map(step => step.title), 'Quick check'].map((title, position) => (
          <li key={title}><button type="button" className={position < furthest || passed ? 'done' : ''} aria-current={position === index ? 'step' : undefined} disabled={position > furthest} onClick={() => go(position)}><span className="visually-hidden">{title}</span></button></li>
        ))}
      </ol>

      {!inQuiz ? (
        <section className="lesson-stage panel">
          <LessonDiagram lesson={lesson} stepIndex={index} />
          <div className="lesson-copy" key={index}>
            <span className="eyebrow">STEP {index + 1} OF {last}</span>
            <h2 ref={headingRef} tabIndex={-1}>{lesson.steps[index].title}</h2>
            <p>{lesson.steps[index].text}</p>
            {lesson.steps[index].note && <p className="lesson-note">{lesson.steps[index].note}</p>}
          </div>
          <footer>
            <button type="button" className="button secondary" disabled={index === 0} onClick={() => go(index - 1)}><ArrowLeft size={15} />Back</button>
            <button type="button" className="button primary" onClick={() => go(index + 1)}>{index + 1 === last ? 'Go to the quick check' : 'Next'}<ArrowRight size={15} /></button>
          </footer>
        </section>
      ) : (
        <Quiz lesson={lesson} headingRef={headingRef} onPass={() => { if (!passed) setJustPassed(true); setPassed(true); saveLessonProgress(lesson.id, last, true) }} />
      )}

      {inQuiz && passed && (
        <section className="lesson-done panel" aria-live="polite">
          {justPassed && <Burst />}
          <div><span className="eyebrow">LESSON COMPLETE</span><h2>{justPassed ? <>+<CountUp value={xp.lessons[lesson.id as keyof typeof xp.lessons]} /> XP. Now use it.</> : 'Now use it.'}</h2><p>{lab.title}: {lab.subtitle}</p></div>
          <div className="lesson-done-actions"><Link className="button primary" to={`/practice/${lab.slug}`}><FlaskConical size={15} />Open the lab</Link>{next && <Link className="button secondary" to={`/learn/${next.id}`}>Next: {next.title}<ArrowRight size={15} /></Link>}</div>
        </section>
      )}
    </main>
  )
}

function Quiz({ lesson, headingRef, onPass }: { lesson: Lesson; headingRef: React.RefObject<HTMLHeadingElement | null>; onPass: () => void }) {
  const [picked, setPicked] = useState<Record<number, number>>({})
  const answered = Object.keys(picked).length
  const right = lesson.quiz.filter((item, index) => picked[index] === item.answer).length
  const finished = answered === lesson.quiz.length

  function pick(question: number, option: number) {
    const next = { ...picked, [question]: option }
    setPicked(next)
    if (lesson.quiz.every((item, index) => next[index] === item.answer)) onPass()
  }

  return (
    <section className="lesson-quiz panel">
      <span className="eyebrow">QUICK CHECK</span>
      <h2 ref={headingRef} tabIndex={-1}>Three questions, no timer</h2>
      {lesson.quiz.map((item, index) => {
        const choice = picked[index]
        const correct = choice === item.answer
        return (
          <fieldset key={item.question}>
            <legend>{index + 1}. {item.question}</legend>
            <div>{item.options.map((option, position) => (
              <button type="button" key={option} aria-pressed={choice === position} disabled={correct} className={choice === position ? (correct ? 'right' : 'wrong') : ''} onClick={() => pick(index, position)}>
                {choice === position && (correct ? <Check size={15} /> : <X size={15} />)}{option}
              </button>
            ))}</div>
            {choice !== undefined && <p className={correct ? 'right' : 'wrong'} role="status">{correct ? item.why : 'Not that one. Try again.'}</p>}
          </fieldset>
        )
      })}
      {finished && right < lesson.quiz.length && <button type="button" className="button secondary" onClick={() => setPicked({})}><RotateCcw size={14} />Start the check again</button>}
    </section>
  )
}
