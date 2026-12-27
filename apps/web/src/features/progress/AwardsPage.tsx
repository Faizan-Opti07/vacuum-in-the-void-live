import { Lock, Trophy } from 'lucide-react'
import { awardIcons } from './awardIcons'
import { awards } from './awards'
import { useProgressStats } from './progressStore'
import './progress.css'

export function AwardsPage() {
  const stats = useProgressStats()
  const rows = awards.map(award => ({ award, value: award.progress(stats) }))
  const unlocked = rows.filter(row => row.value >= 1).length

  return (
    <main className="page awards-page">
      <header className="page-heading"><div><h1>Awards</h1><p>{unlocked} of {awards.length} unlocked. Badges unlock automatically as you finish rooms, lessons and cases.</p></div></header>
      <div className="award-grid">
        {rows.map(({ award, value }, index) => {
          const Icon = awardIcons[award.icon] ?? Trophy
          const done = value >= 1
          return (
            <article key={award.id} className={`panel award-card ${done ? 'unlocked' : 'locked'} award-${award.tone}`} style={{ animationDelay: `${Math.min(index, 14) * 35}ms` }}>
              <div className="award-icon">{done ? <Icon size={26} /> : <Lock size={22} />}</div>
              <h2>{award.title}</h2>
              <p>{award.description}</p>
              {done ? <span className="award-state">Unlocked</span> : <div className="award-progress"><div className="progress"><i style={{ width: `${Math.round(value * 100)}%` }} /></div><small>{Math.round(value * 100)}%</small></div>}
            </article>
          )
        })}
      </div>
    </main>
  )
}
