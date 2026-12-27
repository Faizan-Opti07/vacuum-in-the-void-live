import { Check } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { DataNotice, SignInFirst } from '@/features/auth/AccountNotice'
import { useAuth } from '@/features/auth/AuthProvider'
import { api, ApiError } from '@/shared/api'
import { useServerAction, useServerData } from '@/shared/useServerData'
import { DailyQuiz, type Outcome } from './DailyQuiz'
import { dailyLesson, dailyQuestions } from './dailyQuiz'
import './mission.css'

interface MissionTask { id: string; title: string; xp: number; completed: boolean }
interface Mission { date: string; tasks: MissionTask[]; all_done: boolean; reward_tokens: number; streak: number; lifetime_xp: number; unlocked_tier: string; quiz_retry_in_seconds: number }
interface TaskResult { xp_awarded: number; unlocked_tier: string; tier_upgraded: boolean; mission_complete: boolean; tokens_awarded?: number }

export function MissionPage() {
  const { user, token } = useAuth()
  return (
    <main className="page mission-page">
      <header className="page-heading"><div><h1>Daily mission</h1><p>Four tasks a day. Finish all four to earn tokens and keep your streak.</p></div><Link className="button secondary" to="/wallet">Token wallet</Link></header>
      {user && token ? <MissionView token={token} /> : <SignInFirst><h2>The mission needs an account</h2><p>The server keeps your tasks, streak and tokens. Sign in to see today’s mission.</p></SignInFirst>}
    </main>
  )
}

function MissionView({ token }: { token: string }) {
  const [mission, reload] = useServerData<Mission>('/missions/daily', token)
  const { busy, error, run } = useServerAction()
  const [asked, setAsked] = useState('')
  const [done, setDone] = useState('')

  // The quiz opens again by itself when the waiting time is over.
  const wait = mission.state === 'ready' ? mission.data.quiz_retry_in_seconds : 0
  useEffect(() => {
    if (!wait) return
    const timer = window.setTimeout(reload, wait * 1000 + 500)
    return () => window.clearTimeout(timer)
  }, [wait, reload])

  if (mission.state !== 'ready') return <DataNotice data={mission} what="daily missions" reload={reload} />
  const { date, tasks, all_done: allDone, reward_tokens: reward, streak, lifetime_xp: xp } = mission.data
  const finished = tasks.filter(task => task.completed).length
  const lesson = dailyLesson(date)

  async function complete(task: string, body?: { score: number }): Promise<Outcome> {
    let outcome: Outcome = 'unsent'
    setAsked(task); setDone('')
    await run(task, async () => {
      try {
        const result = await api<TaskResult>(`/missions/daily/tasks/${task}/complete`, { method: 'POST', token, body })
        outcome = 'counted'
        setDone([`+${result.xp_awarded} mission XP.`, result.tier_upgraded && `You reached the ${result.unlocked_tier} tier.`, result.mission_complete && `Mission complete: ${result.tokens_awarded} tokens are in your wallet.`].filter(Boolean).join(' '))
      } catch (problem) {
        // With a failed quiz the server starts the waiting time, so the page needs the new state too.
        if (problem instanceof ApiError && problem.status) reload()
        if (problem instanceof ApiError && problem.status === 400) outcome = 'refused'
        throw problem
      }
      reload()
    })
    return outcome
  }

  const check = (task: string, label: string) => <button type="button" className="button secondary compact" disabled={busy !== null} onClick={() => void complete(task)}>{busy === task ? 'Checking…' : label}</button>
  const parts: Record<string, { text: ReactNode; action: ReactNode }> = {
    lesson: {
      text: <>Today: <Link to={`/learn/${lesson.id}`}>{lesson.title}</Link>. The server takes your word for it, so read it first.</>,
      action: check('lesson', 'I have read it'),
    },
    lab: {
      text: <>Run any attack in <Link to="/networks">one of your networks</Link> today. It is saved by itself.</>,
      action: check('lab', 'Check my simulations'),
    },
    ctf: {
      text: <>Run an attack that the firewall in <Link to="/networks">your network</Link> stops today.</>,
      action: check('ctf', 'Check my simulations'),
    },
    quiz: { text: 'Five questions about today’s lesson and the two after it. Four right is enough.', action: null },
  }
  const needsNetwork = tasks.some(task => (task.id === 'lab' || task.id === 'ctf') && !task.completed)

  return (
    <>
      <section className="panel mission-summary">
        <div className="mission-count">
          <h2>{new Date(`${date}T00:00:00Z`).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}</h2>
          <p>{allDone ? `All done. The ${reward} tokens for today are in your wallet.` : `${finished} of ${tasks.length} done. All of them together earn ${reward} tokens.`}</p>
          <div className="progress" role="progressbar" aria-label="Tasks done today" aria-valuemin={0} aria-valuemax={tasks.length} aria-valuenow={finished}><i style={{ width: `${finished / tasks.length * 100}%` }} /></div>
        </div>
        <dl>
          <div><dt>Mission streak</dt><dd>{streak} day{streak === 1 ? '' : 's'}</dd></div>
          <div><dt>Mission XP</dt><dd>{xp.toLocaleString()}</dd></div>
        </dl>
      </section>

      {needsNetwork && <p className="panel mission-note">Two of today’s tasks need an attack on a network of your own. <Link to="/networks">Open my networks</Link> to build one or to attack one you have. The Attack Lab and the lab rooms do not count for them.</p>}

      <ol className="panel mission-tasks">{tasks.map(task => {
        const part = parts[task.id]
        return (
          <li key={task.id} className={task.completed ? 'done' : ''}>
            <span className="mission-mark">{task.completed && <Check size={16} />}<span className="visually-hidden">{task.completed ? 'Done' : 'Not done'}</span></span>
            <div className="mission-task">
              <h3>{task.title}</h3>
              {!task.completed && part && <p>{part.text}</p>}
              <div role="status">{asked === task.id && done && <p className="action-done">{done}</p>}</div>
              {asked === task.id && error && <p className="action-error" role="alert">{error}</p>}
              {task.id === 'quiz' && <DailyQuiz key={date} questions={dailyQuestions(date)} completed={task.completed} wait={wait} busy={busy !== null} send={score => complete('quiz', { score })} />}
            </div>
            <span className="mission-xp">+{task.xp} XP</span>
            {!task.completed && part?.action}
          </li>
        )
      })}</ol>
      <p className="mission-foot">Mission XP is counted apart from the lab XP in the top bar. The day changes at midnight in the time zone you signed up in.</p>
    </>
  )
}
