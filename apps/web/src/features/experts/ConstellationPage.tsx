import { ArrowUpRight, BadgeCheck, ClipboardCheck, Sparkles, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DataNotice } from '@/features/auth/AccountNotice'
import { useAuth } from '@/features/auth/AuthProvider'
import { useLeaderboard } from '@/features/leaderboard/useLeaderboard'
import { useServerData } from '@/shared/useServerData'
import { joinStars, placeStars } from './constellation'
import { initials, job, skills, type Expert, type LiveSession } from './experts'
import { useSessions } from './useSessions'
import { SessionList } from './SessionList'
import './experts.css'

const MOST_STARS = 14

export function ConstellationPage() {
  const { user } = useAuth()
  const [experts, reload] = useServerData<Expert[]>('/experts')
  const [sessions, reloadSessions] = useSessions()
  const [skill, setSkill] = useState('')
  const all = experts.state === 'ready' ? experts.data : []
  const planned = sessions.state === 'ready' ? sessions.data : []
  const known = Object.keys(skills).filter(id => all.some(expert => expert.skills.includes(id)))
  const chosen = known.includes(skill) ? skill : ''

  return (
    <main className="page experts-page">
      <Sky experts={all} sessions={planned} />
      {experts.state !== 'ready' ? <DataNotice data={experts} what="the Constellation of experts" reload={reload} /> : (
        <div className="experts-columns">
          <div>
            <section aria-labelledby="sessions-title">
              <h2 id="sessions-title">Live sessions</h2>
              {planned.length ? <SessionList sessions={planned} reload={reloadSessions} />
                : <p className="panel experts-none">{sessions.state === 'loading' ? 'Loading…' : 'No session is planned right now. When an expert plans one, it appears here and you can save a seat.'}</p>}
            </section>
            <section aria-labelledby="experts-title">
              <h2 id="experts-title">{all.some(expert => expert.is_sample) ? 'Experts' : 'Verified experts'}</h2>
              {all.some(expert => expert.is_sample) && <p className="experts-note">“Sample” means made up for testing. These are not real people.</p>}
              {known.length > 1 && <div className="skill-filter" role="group" aria-label="Field">
                <button type="button" aria-pressed={!chosen} onClick={() => setSkill('')}>All</button>
                {known.map(id => <button type="button" key={id} aria-pressed={chosen === id} onClick={() => setSkill(id)}>{skills[id]}</button>)}
              </div>}
              {all.length ? <ul className="expert-cards">{all.filter(expert => !chosen || expert.skills.includes(chosen)).map(expert => <ExpertCard key={expert.id} expert={expert} live={planned.some(item => item.status === 'live' && item.expert.id === expert.id)} />)}</ul>
                : <p className="panel experts-none">Nobody has been verified yet. The first star of this sky is still free.</p>}
            </section>
          </div>
          <aside>
            {user?.role === 'admin' && <Link className="panel experts-side link" to="/experts/review"><ClipboardCheck size={20} aria-hidden="true" /><div><h2>Check applications</h2><p>Look at the proof of people who want to join.</p></div></Link>}
            <section className="panel experts-side">
              <Sparkles size={20} aria-hidden="true" />
              <div><h2>Do you work in security?</h2><p>Share what the job is really like. An admin checks who you are first, so learners can trust the badge.</p><Link className="button secondary" to="/experts/desk">{user ? 'Open your expert desk' : 'Become an expert'}</Link></div>
            </section>
            <RisingLearners />
          </aside>
        </div>
      )}
    </main>
  )
}

/** The heading, with every expert as a star. Stars of the same field are joined. */
function Sky({ experts, sessions }: { experts: Expert[]; sessions: LiveSession[] }) {
  const stars = useMemo(() => placeStars(experts.slice(0, MOST_STARS)), [experts])
  const lines = useMemo(() => joinStars(stars), [stars])
  return (
    <header className="experts-sky panel">
      <div className="sky-words">
        <h1>Constellation</h1>
        <p>Networking with people who do the job. Meet verified security experts, join their live calls and ask what the industry needs right now.</p>
      </div>
      <div className="sky-map" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">{lines.map(([a, b], i) => <line key={b.expert.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} style={{ animationDelay: `${0.3 + i * 0.12}s` }} />)}</svg>
        {Array.from({ length: 26 }, (_, i) => <i key={i} style={{ left: `${(i * 61.8 + 7) % 100}%`, top: `${(i * 38.2 + 11) % 96}%`, animationDelay: `${(i % 7) * -0.9}s` }} />)}
        {stars.map(({ expert, x, y }, i) => (
          <a key={expert.id} href={`#expert-${expert.id}`} tabIndex={-1} className={sessions.some(item => item.status === 'live' && item.expert.id === expert.id) ? 'live' : ''} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.12}s` }}>
            <b>{initials(expert.full_name)}</b><span>{expert.full_name}</span>
          </a>
        ))}
      </div>
    </header>
  )
}

function ExpertCard({ expert, live }: { expert: Expert; live: boolean }) {
  return (
    <li className="panel expert-card" id={`expert-${expert.id}`}>
      <header><span className="expert-star" aria-hidden="true">{initials(expert.full_name)}</span>
        <div><h3>{expert.full_name}{expert.is_sample ? <span className="expert-sample">Sample</span> : <BadgeCheck size={17} aria-label="Verified by an admin" />}</h3><p>{job(expert)}</p></div>{live && <em>Live</em>}</header>
      <p className="expert-bio">{expert.bio}</p>
      <ul>{expert.skills.map(id => <li key={id}>{skills[id] ?? id}</li>)}</ul>
      <footer><small>{[expert.years > 0 && `${expert.years} year${expert.years === 1 ? '' : 's'} in the field`, expert.sessions_held > 0 && `${expert.sessions_held} session${expert.sessions_held === 1 ? '' : 's'} held`].filter(Boolean).join(' · ')}</small>
        {!expert.is_sample && <a href={expert.profile_url} target="_blank" rel="noopener noreferrer nofollow">Public profile<ArrowUpRight size={14} aria-hidden="true" /></a>}</footer>
    </li>
  )
}

/** The best of the leaderboard. An expert sees the XP of learners who are listed there. */
function RisingLearners() {
  const { user } = useAuth()
  const board = useLeaderboard()
  const rows = board.state === 'ready' ? board.rows.filter(row => row.xp > 0).slice(0, 5) : []
  return (
    <section className="panel experts-side">
      <Trophy size={20} aria-hidden="true" />
      <div><h2>Get noticed</h2>
        <p>{user?.show_on_leaderboard ? 'You are on the leaderboard, so experts see your XP next to your name in a live session.' : 'Join the leaderboard, and experts see your XP next to your name in a live session.'}</p>
        {rows.length > 0 && <ol>{rows.map(row => <li key={row.username}><span>{row.username}</span><b>{row.xp.toLocaleString()} XP</b></li>)}</ol>}
        <Link className="button secondary" to="/leaderboard">Leaderboard</Link></div>
    </section>
  )
}
