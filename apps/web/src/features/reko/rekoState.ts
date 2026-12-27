import { useSyncExternalStore } from 'react'

/** Whether REKo is on the page, whether he walks or sits still, and whether his chat is open. */
const KEY = 'vitv-reko'
type Choice = 'on' | 'still' | 'off'
const listeners = new Set<() => void>()
let state = { ...from(read()), open: false, asked: '' }

function read(): Choice {
  try {
    const saved = window.localStorage.getItem(KEY)
    return saved === 'off' || saved === 'still' ? saved : 'on'
  } catch { return 'on' /* Storage unavailable: use the default. */ }
}
function from(choice: Choice) { return { shown: choice !== 'off', walks: choice !== 'still' } }
function set(next: Partial<typeof state>) {
  state = { ...state, ...next }
  listeners.forEach(listener => listener())
}
function choose(choice: Choice, open: boolean) {
  try { window.localStorage.setItem(KEY, choice) } catch { /* The choice lasts until reload. */ }
  set({ ...from(choice), open })
}
export const showReko = (shown: boolean) => choose(shown ? 'on' : 'off', false)
/** Lets him walk, or makes him sit where he is. */
export const letRekoWalk = (walks: boolean) => choose(walks ? 'on' : 'still', state.open)
/** Opens his chat from anywhere, even when he himself is switched off. */
export const openReko = (question = '') => set({ open: true, asked: question })
/** Hands the question over once. */
export function takeQuestion() {
  const { asked } = state
  if (asked) set({ asked: '' })
  return asked
}
export const closeReko = () => set({ open: false })
export const toggleReko = () => set({ open: !state.open })
export const useReko = () => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener) } }, () => state)
