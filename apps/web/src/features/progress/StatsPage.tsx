import { ArrowRight, CheckCircle2, FlaskConical, ListChecks, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { awards } from './awards'
import { SkillRadar } from '@/shared/SkillRadar'
import { CountUp } from '@/shared/motion/CountUp'
import { useProgressStats } from './progressStore'
import { syncText, useSyncState } from './sync'
import { labs } from '@/features/labs/catalog/labs'
import './progress.css'

export function StatsPage() {
  const stats = useProgressStats()
  const sync = useSyncState()
  const unlocked = awards.filter(award => award.progress(stats) >= 1).length
  const next = labs.find(lab => stats.startedLabs.includes(lab)) ?? labs.find(lab => !stats.completedLabs.includes(lab))

  return (
    <main className="page stats-page">
      <header className="page-heading"><div><h1>Your progress</h1><p>{syncText[sync]}</p></div>{next && <Link className="button primary" to={`/practice/${next.slug}`}>Continue: {next.title}<ArrowRight size={15} /></Link>}</header>

      <section className="stat-tiles">
        <article className="panel stat-tile"><Zap size={20} /><strong><CountUp value={stats.xp} /></strong><span>XP earned of {stats.possibleXp.toLocaleString()}</span></article>
        <article className="panel stat-tile"><CheckCircle2 size={20} /><strong>{stats.completedLabs.length}/{labs.length}</strong><span>rooms completed</span></article>
        <article className="panel stat-tile"><ListChecks size={20} /><strong>{stats.lessonsDone.length} · {stats.casesDone.length}</strong><span>lessons done · cases solved</span></article>
        <article className="panel stat-tile"><FlaskConical size={20} /><strong>{unlocked}/{awards.length}</strong><span>awards unlocked</span></article>
      </section>

      <div className="stats-columns">
        <section className="panel stats-tracks" aria-labelledby="tracks-heading">
          <h2 id="tracks-heading">Tracks</h2>
          {stats.categories.map(row => {
            const percent = row.tasksTotal ? Math.round((row.tasksDone / row.tasksTotal) * 100) : 0
            return (
              <div className="track-row" key={row.category}>
                <div><b>{row.category}</b><small>{row.completed}/{row.labs} rooms · {row.xp} XP</small></div>
                <div className="progress"><i style={{ width: `${percent}%` }} /></div>
                <span>{percent}%</span>
              </div>
            )
          })}
        </section>

        <section className="panel stats-radar" aria-labelledby="radar-heading">
          <h2 id="radar-heading">Skill radar</h2>
          <SkillRadar categories={stats.categories} />
        </section>
      </div>

      <section aria-labelledby="history-heading">
        <div className="section-header"><h2 id="history-heading">Completed rooms</h2><Link to="/leaderboard">Leaderboard →</Link></div>
        {stats.completedLabs.length ? (
          <div className="completed-list">{stats.completedLabs.map(lab => <Link className="panel completed-row" key={lab.slug} to={`/practice/${lab.slug}`}><CheckCircle2 size={16} /><b>{lab.title}</b><span>{lab.category}</span><span>+{lab.xp} XP</span></Link>)}</div>
        ) : <p className="panel empty-state">No rooms finished yet. Complete every task and the checkpoint in a room to earn its XP.</p>}
      </section>
    </main>
  )
}
