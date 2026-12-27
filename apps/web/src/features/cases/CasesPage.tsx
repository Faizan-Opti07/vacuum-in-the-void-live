import { ArrowRight, Check, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import xp from '@vacuum/shared/xp.json'
import { caseProgress, useProgressStats } from '@/features/progress/progressStore'
import { cases } from './cases'
import './cases.css'

export function CasesPage() {
  const stats = useProgressStats()
  return (
    <main className="page case-list-page">
      <header className="page-heading"><div><h1>Investigation cases</h1><p>No step-by-step tasks here. You get the logs and four questions. {stats.casesDone.length} of {cases.length} solved.</p></div></header>
      <div className="case-list">
        {cases.map(item => {
          const progress = caseProgress(item.id)
          const solved = progress?.solved.length ?? 0
          return (
            <Link className={`case-card panel ${progress?.done ? 'solved' : ''}`} to={`/cases/${item.id}`} key={item.id}>
              <CaseArt bars={item.chart.bars} spikes={item.chart.spikes} peaks={item.chart.peaks} />
              <div className="case-card-body">
                <div><span className="badge danger">CASE {item.number}</span><span className={`difficulty difficulty-${item.difficulty.toLowerCase()}`}>{item.difficulty}</span></div>
                <h2>{item.title}</h2>
                <p>{item.summary}</p>
                <small>{item.skills} · +{xp.cases[item.id as keyof typeof xp.cases]} XP</small>
                <b>{progress?.done ? <><Check size={15} />Solved · open again</> : solved ? <>{solved} of {item.questions.length} answered <ArrowRight size={15} /></> : <><Search size={14} />Open the case</>}</b>
              </div>
            </Link>
          )
        })}
      </div>
    </main>
  )
}

/** The case's own event chart, used as its cover. */
function CaseArt({ bars, spikes, peaks }: { bars: number[]; spikes: number[]; peaks: number[] }) {
  return <div className="case-art" aria-hidden="true">{bars.map((height, index) => <i key={index} className={peaks.includes(index) ? 'critical' : spikes.includes(index) ? 'warning' : ''} style={{ height: `${height}%` }} />)}</div>
}
