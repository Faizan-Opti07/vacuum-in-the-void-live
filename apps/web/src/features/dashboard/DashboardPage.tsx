import { ArrowRight } from 'lucide-react'
import '@/features/labs/labCard.css'
import './dashboard.css'
import { Link } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { useLeaderboard } from '@/features/leaderboard/useLeaderboard'
import { CountUp } from '@/shared/motion/CountUp'
import { ProgressRing } from '@/shared/ProgressRing'
import { SectionHeader } from '@/shared/SectionHeader'
import { journey, recommendations } from './data'
import { LAB_TASK_COUNT, labProgressPercent, labTasksDone, useProgressStats } from '@/features/progress/progressStore'
import { labTasks } from '@/features/labs/catalog/labTasks'
import { LabArt } from '@/features/labs/LabArt'
import { findLab, labs } from '@/features/labs/catalog/labs'

const XP_PER_LEVEL = 1000

function greeting(hour = new Date().getHours()) {
  return hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

/** Plan of the NovaTech network as it is now: web and database share one zone. */
function MissionNetwork() {
  return (
    <svg className="mission-plan" viewBox="0 0 500 280" role="img" preserveAspectRatio="xMidYMid slice">
      <title>Attack route from the internet through the web server to the NovaTech database</title>
      <g className="plan-zone"><rect x="196" y="52" width="276" height="182" rx="5" /><path d="M334 66v154" /></g>
      <g className="plan-cables"><path d="M74 143h60M178 143h73M291 143h84" /></g>
      <path className="plan-route" d="M74 143h60M178 143h73M291 143h84" />
      <g className="plan-boxes">
        <path d="M46 158a15 15 0 0 1-2-30 19 19 0 0 1 36-4 14 14 0 0 1 3 34z" />
        <path d="M134 124h44v38h-44zM134 137h44M134 150h44M149 124v13M164 124v13M142 137v13M157 137v13M171 137v13M149 150v12M164 150v12" />
        <path d="M251 113h40v60h-40zM251 128h40M251 143h40M258 120h12M258 135h12" />
        <path d="M375 124c0-12 44-12 44 0v38c0 12-44 12-44 0zM375 124c0 12 44 12 44 0M375 143c0 12 44 12 44 0" />
      </g>
      <g className="plan-names"><text x="62" y="182">Internet</text><text x="156" y="184">fw-edge</text><text x="271" y="195">web-01</text><text x="397" y="195">db-01</text></g>
      <g className="plan-notes"><text x="208" y="70">10.10.24.0/24</text><text x="271" y="210">443, 22</text><text x="397" y="210">3306</text></g>
      <text className="plan-warning" x="333" y="134">any port</text>
    </svg>
  )
}

function TopLearners() {
  const board = useLeaderboard()
  if (board.state !== 'ready') return <p className="leaderboard-card panel empty-note">{board.state === 'loading' ? 'Loading…' : 'The leaderboard is not available right now.'}</p>
  if (!board.rows.length) return <p className="leaderboard-card panel empty-note">Nobody is listed yet. You can join from your account page.</p>
  return <article className="leaderboard-card panel">{board.rows.slice(0, 3).map((row, index) => <div className="learner" key={row.username}><span className={`learner-avatar learner-${index}`}>{row.username.slice(0, 2).toUpperCase()}</span><div><b>{row.username}</b><small>{row.rooms} room{row.rooms === 1 ? '' : 's'}</small></div><strong>{row.xp.toLocaleString()} XP</strong></div>)}</article>
}

export function DashboardPage() {
  const { user } = useAuth()
  const stats = useProgressStats()
  const mission = findLab('build-a-dmz')!
  const missionDone = labTasksDone(mission.slug)
  const current = stats.startedLabs[0] ?? labs.find(lab => !stats.completedLabs.includes(lab)) ?? labs[0]
  const currentDone = labTasksDone(current.slug)
  const currentPercent = labProgressPercent(current)
  const isNew = (slug: string) => ![...stats.completedLabs, ...stats.startedLabs, current].some(lab => lab.slug === slug)
  const suggested = recommendations.filter(isNew).slice(0, 3)
  const firstOpenStage = journey.findIndex(item => !stats.completedLabs.some(lab => lab.slug === item.slug))
  const stageIndex = firstOpenStage === -1 ? journey.length : firstOpenStage
  const stage = journey[stageIndex]
  const level = Math.floor(stats.xp / XP_PER_LEVEL) + 1
  const taskPercent = Math.round((stats.tasksDone / stats.tasksTotal) * 100)
  const weekTasks = stats.week.reduce((sum, day) => sum + day.tasks, 0)
  const busiest = Math.max(1, ...stats.week.map(day => day.tasks))

  return (
    <main className="page dashboard-page">
      <div className="page-heading"><div><h1>{greeting()}{user && `, ${user.username}`}</h1><p>{missionDone === LAB_TASK_COUNT ? 'Your NovaTech network is locked down.' : 'Your NovaTech network has one exposed service.'}</p></div>{stats.streak > 0 && <strong className="streak">🔥 {stats.streak}-day streak</strong>}</div>

      <section className="hero-mission panel">
        <div className="hero-copy">
          <span className="eyebrow">NOVATECH · MISSION</span>
          <h2>The web server is talking to the database.</h2>
          <p>Build a DMZ, restrict the route, then test your firewall against a simulated attack.</p>
          <Link className="button primary" to={`/practice/${mission.slug}`}>{missionDone === 0 ? 'Start mission' : missionDone === LAB_TASK_COUNT ? 'Review mission' : 'Continue mission'} <ArrowRight size={16} /></Link>
          <div className="mission-meta"><span><b>{missionDone}/{LAB_TASK_COUNT}</b> tasks</span><span><b>{mission.duration} min</b></span><span><b>+{mission.xp}</b> XP</span></div>
        </div>
        <MissionNetwork />
      </section>

      <SectionHeader title="Today" action={<Link to="/learn">View learning path →</Link>} />
      <section className="today-grid">
        <article className="continue-card panel">
          <LabArt slug={current.slug} />
          <div className="continue-copy"><span className="badge success">{currentDone ? 'IN PROGRESS' : 'UP NEXT'}</span><h3>{current.title}</h3><p>{currentDone ? `${currentDone} of ${LAB_TASK_COUNT} tasks done` : `First task: ${labTasks[current.slug][0].title}`}</p><div className="progress-row"><div className="progress"><i style={{ width: `${currentPercent}%` }} /></div><b>{currentPercent}%</b><Link className="button secondary compact" to={`/practice/${current.slug}`}>{currentDone ? 'Resume' : 'Start'}</Link></div></div>
        </article>
        <article className="metric-card panel"><p>Lifetime XP</p><strong><CountUp value={stats.xp} /></strong><span>Level {level} · {(level * XP_PER_LEVEL - stats.xp).toLocaleString()} to next</span><ProgressRing value={Math.round((stats.xp % XP_PER_LEVEL) / XP_PER_LEVEL * 100)} /></article>
        <article className="metric-card panel"><p>Lab tasks</p><strong>{stats.tasksDone}</strong><span>of {stats.tasksTotal} finished</span><ProgressRing value={taskPercent} color="var(--green)" /></article>
      </section>

      <div className="dashboard-columns"><div>
        <SectionHeader title={suggested.length ? 'Recommended next' : 'Replay a room'} action={<Link to="/practice">Browse all labs →</Link>} />
        <div className="recommendations">{(suggested.length ? suggested : recommendations.slice(0, 3)).map(slug => {
          const lab = findLab(slug)!
          return <Link className="recommendation panel" key={slug} to={`/practice/${slug}`}><LabArt slug={slug} /><div className="recommendation-copy"><h3>{lab.title}</h3><p>{lab.difficulty}, {lab.duration} min, {lab.xp} XP</p></div></Link>
        })}</div>
        <SectionHeader title="This week" action={<Link to="/progress">Open progress →</Link>} />
        <article className="activity-card panel"><div><h3>{weekTasks ? `${weekTasks} task${weekTasks === 1 ? '' : 's'} finished` : 'Nothing finished yet this week'}</h3><p>{weekTasks ? 'Lab tasks per day' : 'Finish one lab task and it shows up here.'}</p></div>
          <div className="activity-bars">{stats.week.map((day, index) => <div key={index}><div className="activity-column"><b>{day.tasks || ''}</b><i style={{ height: `${(day.tasks / busiest) * 100}%` }} /></div><span>{day.label}</span></div>)}</div>
        </article>
      </div><aside>
        <SectionHeader title="NovaTech map" action={<Link to="/simulator">Try an attack →</Link>} />
        <article className="journey-card panel"><div><h3>{stage ? `Stage ${stageIndex + 1} · ${stage.name}` : 'All stages complete'}</h3><span>{stageIndex}/{journey.length} DONE</span></div>
          <svg viewBox="0 0 380 205" role="img" aria-label={stage ? `You are at stage ${stageIndex + 1} of ${journey.length}, ${stage.name}` : 'All stages complete'}>
            {journey.slice(1).map((item, index) => <path className={index + 1 <= stageIndex ? 'journey-done' : 'journey-track'} d={item.path} key={item.slug} />)}
            {journey.map((item, index) => <g key={item.slug}>
              <circle className={index === stageIndex ? 'current' : index < stageIndex ? 'done' : ''} cx={item.x} cy={item.y} r={index === stageIndex ? 18 : 15} />
              <text className={index === stageIndex ? 'current-label' : ''} x={item.x} y={index % 2 ? item.y - 28 : item.y + 36}>{index === stageIndex ? 'YOU ARE HERE' : item.name.toUpperCase()}</text>
            </g>)}
          </svg>
          <footer>{stage ? <Link to={`/practice/${stage.slug}`}>Next: {findLab(stage.slug)!.title} →</Link> : <span>NovaTech is secure.</span>}</footer></article>
        <SectionHeader title="Top learners" action={<Link to="/leaderboard">Leaderboard →</Link>} />
        <TopLearners />
      </aside></div>
    </main>
  )
}
