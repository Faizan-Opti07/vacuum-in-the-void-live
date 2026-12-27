import { Suspense, useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { useAuth, type User } from '@/features/auth/AuthProvider'
import { PowerButton } from '@/features/auth/PowerButton'
import { useProgressStats } from '@/features/progress/progressStore'
import { AwardToast } from '@/features/progress/AwardToast'
import { Reko } from '@/features/reko/Reko'
import { QuickSearch } from '@/features/search/QuickSearch'
import { KittenPet } from '@/shared/pet/KittenPet'
import { Brand } from '@/shared/Brand'
import { ThemeBackground } from '@/shared/theme/ThemeBackground'
import { ThemePicker } from '@/shared/theme/ThemePicker'
import { useDismiss } from '@/shared/useDismiss'
import { pageAt, pages } from './pages'

/** The side bar has room for one short word. */
const railLinks: Array<[address: string, label: string, wide?: true]> = [
  ['/', 'Home'], ['/learn', 'Learn'], ['/practice', 'Labs'], ['/simulator', 'Attack'], ['/battle', 'Battle'], ['/cases', 'Cases'],
  ['/progress', 'Stats', true], // on a phone the XP counter leads there
  ['/awards', 'Awards'],
]
const menuLinks = ['/progress', '/awards', '/leaderboard', '/experts', '/networks', '/battle', '/mission', '/wallet', '/certificates', '/engine', '/account']

function AccountMenu({ user }: { user: User }) {
  const { open, setOpen, rootRef, buttonRef } = useDismiss()

  return (
    <div className="popover-root" ref={rootRef}>
      <button type="button" className="avatar" ref={buttonRef} aria-expanded={open} aria-controls="account-menu" aria-label={`Account menu for ${user.username}`} onClick={() => setOpen(value => !value)}>{user.username.slice(0, 2).toUpperCase()}</button>
      {open && (
        <div className="popover account-menu" id="account-menu">
          <div><b>{user.username}</b><small>{user.email}</small></div>
          {menuLinks.map(address => pageAt(address)!).map(({ to, name, icon: Icon }) => <Link key={to} to={to} onClick={() => setOpen(false)}><Icon size={16} />{name}</Link>)}
        </div>
      )}
    </div>
  )
}

export function AppLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const navigationType = useNavigationType()
  const stats = useProgressStats()
  const practiceActive = location.pathname.startsWith('/practice')

  // New pages open at the top. Back and forward keep the browser's own scroll position.
  useEffect(() => { if (navigationType !== 'POP') window.scrollTo(0, 0) }, [location.pathname, navigationType])

  useEffect(() => {
    // Rooms, lessons and cases set their own title.
    if (/^\/(practice|learn|cases|experts)\/./.test(location.pathname)) return
    const page = pageAt(location.pathname) ?? pageAt(location.pathname.replace(/^(\/verify|\/networks)\/.*/, '$1')) ?? pageAt('/')!
    document.title = `${page.title ?? page.name} · Vacuum in the Void`
    document.querySelector('meta[name="description"]')?.setAttribute('content', page.text)
  }, [location.pathname])

  return (
    <>
    <ThemeBackground />
    <div className="app">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="topbar">
        <Brand />
        <nav className="primary-nav" aria-label="Primary navigation">
          <NavLink to="/">Home</NavLink>
          <NavLink to="/learn">Learn</NavLink>
          <NavLink className={practiceActive ? 'active' : ''} to="/practice">Labs</NavLink>
          <NavLink to="/simulator">Attack Lab</NavLink>
          <NavLink to="/cases">Cases</NavLink>
          <NavLink to="/experts">Experts</NavLink>
        </nav>
        <div className="topbar-actions">
          <QuickSearch pages={pages} />
          <NavLink className="counter counter-xp" to="/progress" title="XP earned from completed rooms">⚡ {stats.xp.toLocaleString()} XP</NavLink>
          <NavLink className="counter counter-streak" to="/progress" title="Days in a row with at least one task finished" aria-label={`${stats.streak} day streak`}>🔥 {stats.streak}</NavLink>
          <ThemePicker />
          {user ? <><AccountMenu user={user} /><PowerButton /></> : <Link className="button primary compact" to="/login" state={{ from: location.pathname }}>Sign in</Link>}
        </div>
      </header>
      <div className="app-body">
        <aside className="rail" aria-label="Section navigation">
          {railLinks.map(([to, label, wide]) => {
            const Icon = pageAt(to)!.icon
            return (
              <NavLink key={to} to={to} end={to === '/'} className={wide ? 'wide-only' : undefined}>
                <Icon size={21} />
                <span>{label}</span>
              </NavLink>
            )
          })}
        </aside>
        <div className="route-content" id="main-content" tabIndex={-1}>
          {/* Loading a page must not blank the navigation, so it suspends in here. */}
          <Suspense fallback={<div className="route-fallback" aria-label="Loading page"><span /></div>}>
            <div className="route-view" key={location.pathname}><Outlet /></div>
          </Suspense>
          <footer className="site-footer"><span>Every target here is simulated. Only test systems you own or have written permission to test.</span><nav aria-label="More pages"><Link to="/guides">Lab guides</Link><Link to="/experts">Experts</Link><Link to="/networks">My networks</Link><Link to="/battle">Red vs Blue</Link><Link to="/mission">Daily mission</Link><Link to="/certificates">Certificates</Link><Link to="/verify">Check a certificate</Link><Link to="/engine">Engine room</Link><Link to="/ethics">Rules and ethics</Link></nav></footer>
        </div>
      </div>
      <KittenPet />
      <Reko />
      <AwardToast />
    </div>
    </>
  )
}
