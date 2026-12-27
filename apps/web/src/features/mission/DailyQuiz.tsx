import { useState, type FormEvent } from 'react'
import type { QuizQuestion } from '@/features/learn/lessons'
import { PASS_SCORE, quizScore } from './dailyQuiz'

/** 'unsent' also stands for a server that could not judge the result, so nothing may be marked. */
export type Outcome = 'counted' | 'refused' | 'unsent'

interface Props {
  questions: QuizQuestion[]
  completed: boolean
  /** Seconds until the server accepts another try. */
  wait: number
  busy: boolean
  send: (score: number) => Promise<Outcome>
}

const minutes = (seconds: number) => { const count = Math.ceil(seconds / 60); return `${count} minute${count === 1 ? '' : 's'}` }

/** The answers are marked only after they are handed in, because a failed try costs ten minutes. */
export function DailyQuiz({ questions, completed, wait, busy, send }: Props) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<Record<number, number>>({})
  const [result, setResult] = useState<{ passed: boolean } | null>(null)
  const answered = Object.keys(picked).length

  async function handIn(event: FormEvent) {
    event.preventDefault()
    const score = quizScore(questions, picked)
    const outcome = await send(score)
    if (outcome !== 'unsent') setResult({ passed: outcome === 'counted' })
  }
  function start() { setPicked({}); setResult(null); setOpen(true) }

  if (result) {
    const wrong = questions.filter((item, index) => picked[index] !== item.answer)
    return (
      <div className="daily-quiz">
        <p><b>{questions.length - wrong.length} of {questions.length} right.</b>{wrong.length > 0 && ' Read these again:'}</p>
        {wrong.length > 0 && <ul>{wrong.map(item => <li key={item.question}><b>{item.question}</b><span>{item.why}</span></li>)}</ul>}
        {!result.passed && (wait > 0 ? <p>You can try again in {minutes(wait)}.</p> : <button type="button" className="button secondary compact" onClick={start}>Try again</button>)}
      </div>
    )
  }
  if (completed) return null
  if (wait > 0) return <p className="daily-quiz-wait">Your last try was below {PASS_SCORE}%. You can try again in {minutes(wait)}.</p>
  if (!open) return <button type="button" className="button secondary compact" onClick={start}>Start the quiz</button>
  return (
    <form className="daily-quiz" onSubmit={event => void handIn(event)}>
      {questions.map((item, index) => (
        <fieldset key={item.question}>
          <legend>{index + 1}. {item.question}</legend>
          {item.options.map((option, position) => <label key={option}><input type="radio" name={`question-${index}`} checked={picked[index] === position} onChange={() => setPicked({ ...picked, [index]: position })} />{option}</label>)}
        </fieldset>
      ))}
      <div className="daily-quiz-end">
        <button type="submit" className="button primary" disabled={busy || answered < questions.length}>{busy ? 'Sending…' : 'Hand in'}</button>
        <span>{answered < questions.length ? `${answered} of ${questions.length} answered` : `Below ${PASS_SCORE}% you wait ten minutes for the next try.`}</span>
      </div>
    </form>
  )
}
