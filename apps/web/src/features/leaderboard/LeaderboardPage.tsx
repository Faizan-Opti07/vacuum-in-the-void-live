import { ChevronRight, Globe2, MapPin, Trophy } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { areaName, countries, regionsOf } from './regions'
import { useAreas, useLeaderboard, type AreaRow } from './useLeaderboard'
import './leaderboard.css'

const link = (country?: string, region?: string) => `/leaderboard${country ? `?country=${country}${region ? `&region=${region}` : ''}` : ''}`
const people = (count: number) => `${count} learner${count === 1 ? '' : 's'}`

export function LeaderboardPage() {
  const { user } = useAuth()
  const [search] = useSearchParams()
  // Only codes we know; anything else in the address falls back to the world.
  const country = countries.find(item => item.code === search.get('country'))?.code
  const region = regionsOf(country).find(item => item.code === search.get('region'))?.code
  const board = useLeaderboard(country, region)
  const areas = useAreas(country)

  // The tabs follow what is open, and otherwise offer the learner's own places.
  const tabCountry = country ?? user?.country ?? undefined
  const tabRegion = region ?? (tabCountry === user?.country ? user?.region ?? undefined : undefined)
  const place = region ?? country

  return (
    <main className="page leaderboard-page">
      <header className="page-heading"><div><h1>Leaderboard</h1><p>Real learners who chose to be listed. XP counts once per room, lesson and case. <Link to="/experts">Experts see it in live sessions.</Link></p></div>{user ? <Link className="button secondary" to="/account">{user.show_on_leaderboard ? 'You are listed' : 'Join the leaderboard'}</Link> : <Link className="button primary" to="/login" state={{ from: '/leaderboard' }}>Sign in to join</Link>}</header>

      <nav className="board-tabs" aria-label="Area">
        <Link to={link()} aria-current={!country ? 'page' : undefined}><Globe2 size={16} aria-hidden="true" />World</Link>
        {tabCountry && <Link to={link(tabCountry)} aria-current={country && !region ? 'page' : undefined}>{areaName(tabCountry)}</Link>}
        {tabCountry && tabRegion && <Link to={link(tabCountry, tabRegion)} aria-current={region ? 'page' : undefined}><MapPin size={16} aria-hidden="true" />{areaName(tabRegion)}</Link>}
        {user && user.country === null && <Link className="board-choose" to="/account">Add your country</Link>}
      </nav>

      <div className="board-columns">
        <section aria-label={`Ranking: ${place ? areaName(place) : 'World'}`}>
          {board.state === 'loading' && <p className="panel empty-state">Loading…</p>}
          {board.state === 'unavailable' && <p className="panel empty-state">The leaderboard is not available right now. Your own progress is safe.</p>}
          {board.state === 'ready' && (board.rows.length ? (
            <ol className="leaderboard panel" key={place}>{board.rows.map((row, index) => (
              <li key={row.username} className={row.username === user?.username ? 'me' : ''} style={{ animationDelay: `${Math.min(index, 12) * 45}ms` }}>
                <span>{index < 3 ? <Trophy size={17} aria-label={`Place ${index + 1}`} /> : index + 1}</span>
                <div><b>{row.username}</b>{row.country && !region && <em>{[row.region && areaName(row.region), !country && areaName(row.country)].filter(Boolean).join(', ')}</em>}</div>
                <small>{row.rooms} room{row.rooms === 1 ? '' : 's'}</small><strong>{row.xp.toLocaleString()} XP</strong>
              </li>
            ))}</ol>
          ) : <p className="panel empty-state">{place ? `Nobody from ${areaName(place)} is listed yet.` : 'Nobody is listed yet.'} Switch it on in your account and be the first.</p>)}
        </section>
        {areas.state === 'ready' && <Standing rows={areas.rows} country={country} region={region} />}
      </div>
    </main>
  )
}

/** Countries, or the regions of the open country, by the XP of all their learners together. */
function Standing({ rows, country, region }: { rows: AreaRow[]; country?: string; region?: string }) {
  // Regions without learners are shown too, so people see there is a place to win.
  const empty = regionsOf(country).filter(item => !rows.some(row => row.code === item.code)).map(item => ({ code: item.code, learners: 0, xp: 0 }))
  const all = [...rows, ...empty]
  if (country && !all.length) return null
  const most = Math.max(1, ...all.map(row => row.xp))
  return (
    <aside className="panel standing">
      <h2>{country ? `Regions of ${areaName(country)}` : 'Countries'}</h2>
      {all.length ? <ol>{all.map(row => (
        <li key={row.code}>
          <Link to={country ? link(country, row.code) : link(row.code)} aria-current={row.code === region ? 'page' : undefined}>
            <b>{areaName(row.code)}</b><strong>{row.xp.toLocaleString()} XP</strong><ChevronRight size={15} aria-hidden="true" />
            <i aria-hidden="true"><span style={{ width: `${row.xp / most * 100}%` }} /></i>
            <small>{row.learners ? people(row.learners) : 'No learners yet'}</small>
          </Link>
        </li>
      ))}</ol> : <p>No listed learner has chosen a country yet.</p>}
    </aside>
  )
}
