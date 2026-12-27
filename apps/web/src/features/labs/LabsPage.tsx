import { BookOpen, ChevronRight, Search, Users } from 'lucide-react'
import { useMemo, useState, type PointerEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { labProgressPercent, useProgressStats } from '@/features/progress/progressStore'
import { labCategories, labs, type Lab, type LabCategory } from '@/features/labs/catalog/labs'
import { CourseCertificateCard } from '@/features/certificates/CourseCertificateCard'
import { photoOf, photoUrl } from './photos'
import { LabArt } from './LabArt'
import { easiestFirst, labGroups } from './labOrder'
import './labCard.css'
import './labs.css'

/** Tells the card where the mouse is, from -1 to 1. labCard.css turns that into tilt, light and depth. */
function followPointer(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse') return
  const box = event.currentTarget.getBoundingClientRect()
  event.currentTarget.style.setProperty('--px', (((event.clientX - box.left) / box.width) * 2 - 1).toFixed(3))
  event.currentTarget.style.setProperty('--py', (((event.clientY - box.top) / box.height) * 2 - 1).toFixed(3))
}
function releasePointer(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty('--px')
  event.currentTarget.style.removeProperty('--py')
}

const minutes = (value: number) => value < 60 ? `${value} min` : value % 60 ? `${Math.floor(value / 60)} h ${value % 60} min` : `${value / 60} h`

function LabCard({ lab, wide }: { lab: Lab; wide?: boolean }) {
  const progress = labProgressPercent(lab)
  return (
    <Link className={`lab-card panel lab-tone-${lab.tone} ${wide ? 'lab-card-wide' : ''}`} to={`/practice/${lab.slug}`} onPointerMove={followPointer} onPointerLeave={releasePointer}>
      {wide ? <div className="lab-photo"><img src={photoUrl(photoOf(lab))} alt="" width={960} height={540} loading="lazy" decoding="async" /></div> : <LabArt slug={lab.slug} />}
      <div className="lab-card-body">
        <div className="lab-card-tags"><span className={`difficulty difficulty-${lab.difficulty.toLowerCase()}`}>{lab.difficulty}</span><span>{lab.category}</span>{wide && <span className="lab-live">Live lab</span>}</div>
        <h3>{lab.title}</h3>
        <p>{lab.subtitle}</p>
        {wide && <ul>{lab.objectives.map(item => <li key={item}>{item}</li>)}</ul>}
        <div className="lab-card-foot">
          <span>{minutes(lab.duration)} · {lab.xp} XP</span>
          {progress >= 100 ? <span className="lab-start lab-done">Completed <ChevronRight size={15} /></span> : progress > 0 ? <span className="lab-progress"><span className="progress"><i style={{ width: `${progress}%` }} /></span>{progress}%</span> : <span className="lab-start">Start room <ChevronRight size={15} /></span>}
        </div>
      </div>
    </Link>
  )
}

const LabGrid = ({ rooms }: { rooms: Lab[] }) => <div className="lab-grid">{rooms.map(lab => <LabCard key={lab.slug} lab={lab} />)}</div>

export function LabsPage() {
  const [params, setParams] = useSearchParams()
  const category = labCategories.find(item => item === params.get('track')) ?? 'All'
  const setCategory = (next: 'All' | LabCategory) => setParams(next === 'All' ? {} : { track: next }, { replace: true, preventScrollReset: true })
  const { startedLabs, completedLabs } = useProgressStats()
  const [query, setQuery] = useState('')
  const resuming = startedLabs.length > 0
  // One full row: rooms already open first, then good first rooms.
  const highlighted = [...startedLabs, ...easiestFirst(labs.filter(lab => lab.featured && !startedLabs.includes(lab) && !completedLabs.includes(lab)))].slice(0, 3)
  const found = useMemo(() => {
    const words = query.trim().toLowerCase()
    return easiestFirst(labs).filter(lab => (category === 'All' || lab.category === category) && (!words || `${lab.title} ${lab.subtitle} ${lab.category}`.toLowerCase().includes(words)))
  }, [category, query])
  const browsing = category === 'All' && !query.trim()

  return (
    <main className="page practice-page">
      <header className="practice-heading">
        <div><span className="eyebrow">HANDS-ON PRACTICE</span><h1>Learn by working the problem.</h1><p>Guided rooms, private machines and investigation workspaces. Everything runs in a safe simulation.</p><p className="practice-buddy"><Users size={16} aria-hidden="true" />Two of you? Open any lab and choose <b>Invite a teammate</b>. You share the lab, chat and call.</p><p className="practice-buddy"><BookOpen size={16} aria-hidden="true" />Stuck? <Link to="/guides">Every lab has a guide</Link>. Try first, then look.</p></div>
        <div className="practice-summary panel"><strong>{labs.length}</strong><span>rooms</span><strong>{startedLabs.length}</strong><span>in progress</span><strong>{completedLabs.length}</strong><span>completed</span></div>
      </header>

      {highlighted.length > 0 && <section aria-labelledby="continue-heading">
        <div className="section-header"><h2 id="continue-heading">{resuming ? 'Continue learning' : 'Good places to start'}</h2><Link to="/learn">View your path →</Link></div>
        <LabGrid rooms={highlighted} />
      </section>}

      <section aria-labelledby="all-labs-heading">
        <div className="lab-browser-head"><h2 id="all-labs-heading">All labs</h2><label className="lab-search"><Search size={17} aria-hidden="true" /><span className="visually-hidden">Search labs</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search rooms and skills" /></label></div>
        <div className="category-filters" role="group" aria-label="Filter labs by category">{labCategories.map(item => <button className={category === item ? 'active' : ''} type="button" aria-pressed={category === item} onClick={() => setCategory(item)} key={item}>{item}</button>)}</div>
        <p className="visually-hidden" role="status">{found.length} room{found.length === 1 ? '' : 's'} shown</p>
        {browsing
          ? labGroups.map(group => {
              const rooms = easiestFirst(labs.filter(lab => group.tracks.includes(lab.category))).sort((a, b) => Number(b.spotlight ?? false) - Number(a.spotlight ?? false))
              const done = rooms.filter(lab => completedLabs.includes(lab)).length
              const last = group === labGroups.at(-1)
              return <section className="lab-group" key={group.name} aria-label={group.name}><header><h3>{group.name}</h3><span>{done} of {rooms.length} done</span></header><div className="lab-grid">{rooms.map(lab => <LabCard key={lab.slug} lab={lab} wide={lab.spotlight} />)}{last && <CourseCertificateCard />}</div></section>
            })
          : found.length
            ? <LabGrid rooms={found} />
            : <div className="empty-labs panel"><Search size={30} /><h3>No rooms found</h3><p>Try a different skill or category.</p></div>}
      </section>
    </main>
  )
}
