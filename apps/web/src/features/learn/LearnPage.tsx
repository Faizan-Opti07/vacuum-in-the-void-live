import { ArrowRight, Check, FlaskConical, Route, TrendingUp } from 'lucide-react'
import '@/features/labs/labCard.css'
import './learn.css'
import { RekoFigure } from '@/features/reko/RekoFigure'
import { openReko } from '@/features/reko/rekoState'
import { Link } from 'react-router-dom'
import { awards } from '@/features/progress/awards'
import { SkillRadar } from '@/shared/SkillRadar'
import { careerPaths } from './data'
import { lessons } from './lessons'
import { lessonProgress, useProgressStats } from '@/features/progress/progressStore'
import { labs } from '@/features/labs/catalog/labs'
import { LabArt } from '@/features/labs/LabArt'

export function LearnPage() {
  const stats = useProgressStats()
  const badges = awards.filter(award => award.progress(stats) >= 1).length
  const taskPercent = Math.round((stats.tasksDone / stats.tasksTotal) * 100)
  const best = stats.categories.reduce((top, row) => row.tasksDone / row.tasksTotal > top.tasksDone / top.tasksTotal ? row : top)
  const busiest = Math.max(1, ...stats.week.map(day => day.tasks))

  return (
    <main className="page learn-page">
      <div className="page-heading"><div><h1>Learning academy</h1><p>Build the foundations, then choose how you want to defend.</p></div><div className="level-progress"><span className="badge neutral">FOUNDATIONS</span><div><div className="progress"><i style={{ width: `${taskPercent}%` }} /></div><small>{stats.tasksDone} of {stats.tasksTotal} lab tasks</small></div></div></div>

      <section className="academy-hero panel"><div><span className="eyebrow cyan">NETWORKING FUNDAMENTALS</span><h2>See what actually happens when devices talk.</h2><p>Follow a packet from your laptop to a web server. Learn IPs, ports, subnets, DNS and routing one step at a time.</p><Link className="button primary" to="/learn/networking">Start the lesson <ArrowRight size={16} /></Link></div><div className="packet-lesson"><span className="orbit orbit-one"><i /></span><span className="orbit orbit-two"><i /></span><svg viewBox="0 0 500 280"><g className="lesson-lines"><line x1="125" y1="80" x2="218" y2="130" /><line x1="380" y1="82" x2="283" y2="130" /><line x1="133" y1="211" x2="220" y2="158" /><line x1="376" y1="211" x2="280" y2="158" /></g><g className="lesson-nodes"><circle cx="250" cy="145" r="40" className="packet-node" /><circle cx="100" cy="70" r="25" /><circle cx="403" cy="70" r="25" /><circle cx="110" cy="223" r="25" /><circle cx="402" cy="223" r="25" /></g><g className="lesson-labels"><text x="100" y="110">CLIENT</text><text x="403" y="110">DNS</text><text x="110" y="263">ROUTER</text><text x="402" y="263">SERVER</text><text className="packet-label" x="250" y="149">PACKET</text></g><circle className="lesson-packet" cx="174" cy="105" r="7"><animate attributeName="cx" values="125;218;283;380" dur="4s" repeatCount="indefinite" /><animate attributeName="cy" values="80;130;130;82" dur="4s" repeatCount="indefinite" /></circle></svg></div></section>

      <section className="academy-stats">{[[Check,stats.completedLabs.length,'Rooms completed','green'],[TrendingUp,`${taskPercent}%`,'Lab tasks done','orange'],[FlaskConical,labs.length,'Hands-on labs','cyan'],[Route,badges,'Badges earned','violet']].map(([Icon,value,label,color]) => { const C = Icon as typeof Check; return <article className="academy-stat panel" key={String(label)}><span className={`stat-icon ${color}`}><C size={20} /></span><div><b>{String(value)}</b><small>{String(label)}</small></div></article> })}</section>

      <div className="academy-columns"><div><div className="section-header"><h2>Choose a career path</h2></div><section className="career-paths" id="paths">{careerPaths.map(path => {
          const rows = stats.categories.filter(row => path.tracks.includes(row.category))
          const total = rows.reduce((sum, row) => sum + row.labs, 0)
          const finished = rows.reduce((sum, row) => sum + row.completed, 0)
          return (
            <article className={`career-card panel ${path.color}`} key={path.title}>
              <LabArt slug={path.shot} />
              <h3>{path.title}</h3><p>{path.description}</p>
              <div className="progress"><i style={{ width: `${(finished / total) * 100}%` }} /></div>
              <footer>{finished} of {total} rooms</footer>
              <nav aria-label={`${path.title} labs`}>{path.tracks.map(track => <Link key={track} to={`/practice?track=${encodeURIComponent(track)}`}>{track}</Link>)}</nav>
            </article>
          )
        })}</section>

        <div className="section-header"><h2>Foundations</h2><span className="section-note">{stats.lessonsDone.length} of {lessons.length} lessons done</span></div><section className="module-grid" id="modules">{lessons.map(lesson => {
          const entry = lessonProgress(lesson.id)
          const percent = Math.round(((entry?.step ?? 0) / (lesson.steps.length + 1)) * 100)
          const state = entry?.done ? 'done' : percent ? 'current' : 'next'
          return <Link className={`module-row panel module-${state}`} key={lesson.id} to={`/learn/${lesson.id}`}><span className="module-number">{lesson.number}</span><div><h3>{lesson.title}</h3><p>{lesson.topics}</p></div>{entry?.done ? <span className="badge success">DONE</span> : percent ? <b className="current-progress">{percent}%</b> : <span className="muted-state">{lesson.minutes} min</span>}</Link>
        })}</section></div>

        <aside><article className="skill-card panel"><h3>Your skill shape</h3><SkillRadar categories={stats.categories} /><footer>{best.tasksDone ? <><span>Strongest: {best.category}</span><b>{best.tasksDone}/{best.tasksTotal} tasks</b></> : <span>Finish a lab task to start shaping it.</span>}</footer></article><article className="weekly-card panel"><h3>This week</h3><div className="weekly-bars">{stats.week.map((day, index) => <div key={index}><i><b style={{ height: `${(day.tasks / busiest) * 100}%` }} /></i><span>{day.label}</span><span className="visually-hidden">: {day.tasks} tasks</span></div>)}</div></article><article className="mentor-card panel"><RekoFigure mood="wave" /><h3>Stuck on a word?</h3><p>REKo explains it in a sentence or two, and gives hints inside the labs.</p><button type="button" className="button secondary" onClick={() => openReko()}>Ask REKo</button></article></aside>
      </div>
    </main>
  )
}
