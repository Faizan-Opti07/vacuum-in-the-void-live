import { useNavigate } from 'react-router-dom'
import { prefersStill } from '@/shared/motion/prefersStill'
import { useAuth } from './AuthProvider'
import './power.css'

const CLOSE_MS = 420
let running = false

/** Switches the screen off like an old monitor, runs `then` while it is dark, and shows the next page. */
function powerDown(then: () => void) {
  if (prefersStill()) return then()
  if (running) return
  running = true
  const screen = document.createElement('div')
  screen.className = 'power-down'
  screen.setAttribute('aria-hidden', 'true')
  screen.innerHTML = '<i></i><i></i><b></b>'
  document.body.append(screen)
  window.setTimeout(() => {
    then()
    screen.classList.add('off')
    window.setTimeout(() => { screen.remove(); running = false }, 450)
  }, CLOSE_MS + 260)
}

/** Signs out. Green while you are signed in, red as soon as you point at it. */
export function PowerButton() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  return (
    <button type="button" className="power-button" aria-label="Sign out" title="Sign out" onClick={() => powerDown(() => { void navigate('/login'); logout() })}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 6.3a8.6 8.6 0 1 0 9.6 0" /><path d="M12 2.6v8.2" /></svg>
    </button>
  )
}
