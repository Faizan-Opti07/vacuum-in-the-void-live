/** The logo needs this long to come together. A page that takes longer to load keeps the splash until it is ready. */
const SHOW_MS = 2000
const STILL_MS = 900
const LONGEST_MS = 8000
const LEAVE_MS = 750

/** Called when the app has started: opens the splash onto the page as soon as there is something to see. A click or a key skips it. */
export function endSplash() {
  const root = document.documentElement
  const splash = document.getElementById('splash')
  if (!splash) return
  if (!root.dataset.splash) { splash.remove(); return }

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const started = performance.getEntriesByName('splash')[0]?.startTime ?? 0
  const pageReady = () => document.querySelector('#root main') !== null
  let skipped = false
  const skip = () => { skipped = true }
  window.addEventListener('pointerdown', skip)
  window.addEventListener('keydown', skip)

  const timer = window.setInterval(() => {
    const shown = performance.now() - started
    if (shown < LONGEST_MS && !(pageReady() && (skipped || shown >= (still ? STILL_MS : SHOW_MS)))) return
    window.clearInterval(timer)
    window.removeEventListener('pointerdown', skip)
    window.removeEventListener('keydown', skip)
    root.dataset.splash = 'leave'
    window.setTimeout(() => { splash.remove(); delete root.dataset.splash }, still ? 0 : LEAVE_MS)
  }, 50)
}
