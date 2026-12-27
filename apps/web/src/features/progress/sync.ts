import { useSyncExternalStore } from 'react'
import { applyRemoteProgress, currentProgress, subscribeProgress } from './progressStore'
import type { ProgressDocument } from './progressDocument'

/** 'local' = not signed in, or the server has no progress route. */
export type SyncState = 'local' | 'saving' | 'saved' | 'offline' | 'expired'

let state: SyncState = 'local'
const listeners = new Set<() => void>()
function setState(next: SyncState) {
  if (state === next) return
  state = next
  listeners.forEach(listener => listener())
}

const SAVE_DELAY = 1200
const RETRY_DELAY = 20_000

/** Keeps an account's progress in step with the server until the returned function is called. */
export function startSync(user: string, token: string) {
  let timer: number | undefined
  let stopped = false
  let running = false
  let again = false
  let sent = ''

  async function push() {
    if (stopped) return
    if (running) { again = true; return }
    running = true
    window.clearTimeout(timer)
    setState('saving')
    const body = JSON.stringify(currentProgress())
    try {
      const response = await fetch('/api/progress', { method: 'PUT', keepalive: document.hidden && body.length < 20_000 /* browsers allow 64 KB */, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body })
      if (stopped) return
      if (response.status === 404) { stop(); return }
      // Signing in again sends everything, so nothing done meanwhile is lost.
      if (response.status === 401) { stop(); setState('expired'); return }
      const result = await response.json().catch(() => null) as { data?: ProgressDocument } | null
      if (!response.ok || !result?.data) throw new Error('Progress was not saved')
      sent = body
      applyRemoteProgress(user, result.data)
      sent = JSON.stringify(currentProgress())
      setState('saved')
    } catch {
      if (stopped) return
      setState('offline')
      timer = window.setTimeout(push, RETRY_DELAY)
    } finally {
      running = false
      if (again && !stopped) { again = false; void push() }
    }
  }

  const unsubscribe = subscribeProgress(() => {
    if (JSON.stringify(currentProgress()) === sent) return
    if (running) { again = true; return }
    window.clearTimeout(timer)
    timer = window.setTimeout(push, SAVE_DELAY)
  })
  // Leaving the page: send what is still waiting. Coming back: pick up work done on another device.
  const onVisibility = () => {
    if (document.hidden && JSON.stringify(currentProgress()) === sent) return
    void push()
  }
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', push)

  function stop() {
    stopped = true
    window.clearTimeout(timer)
    unsubscribe()
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('online', push)
    setState('local')
  }

  void push()
  return stop
}

export const useSyncState = () => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener) } }, () => state)

/** One plain sentence per state, shown on the account and stats pages. */
export const syncText: Record<SyncState, string> = {
  local: 'Progress is saved in this browser.',
  saving: 'Saving…',
  saved: 'Saved to your account. Sign in on any device to continue.',
  offline: 'The server is not responding. Your work is kept in this browser and sent when it is back.',
  expired: 'Your session has ended. Sign out and in again to save your latest work.',
}
