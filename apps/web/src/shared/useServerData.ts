import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, NOT_SUPPORTED } from './api'

export type ServerData<T> =
  | { state: 'loading' }
  /** The server does not have this route, like the small local API. */
  | { state: 'unavailable' }
  | { state: 'error'; message: string; status: number }
  | { state: 'ready'; data: T }

const LOADING = { state: 'loading' } as const

/** Loads one address. `reload` asks again and keeps the old data on the page until the answer is there. */
export function useServerData<T>(path: string | null, token: string | null = null) {
  const [loaded, setLoaded] = useState<{ path: string; result: ServerData<T> } | null>(null)
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const show = (result: ServerData<T>) => { if (!controller.signal.aborted) setLoaded({ path, result }) }
    api<T>(path, { token: token ?? undefined, signal: controller.signal })
      .then(data => show({ state: 'ready', data }))
      .catch((error: unknown) => {
        if (!(error instanceof ApiError)) show({ state: 'error', message: 'Something went wrong. Please try again.', status: 0 })
        else if (error.message === NOT_SUPPORTED) show({ state: 'unavailable' })
        else show({ state: 'error', message: error.message, status: error.status })
      })
    return () => controller.abort()
  }, [path, token, round])
  const reload = useCallback(() => setRound(value => value + 1), [])
  // The answer to an earlier address must never appear under the new one.
  return [loaded && loaded.path === path ? loaded.result : LOADING, reload] as const
}

/** Runs one change at a time. `busy` is the name of the running one; `error` is safe to show. */
export function useServerAction() {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const running = useRef(false)
  async function run(name: string, work: () => Promise<void>) {
    if (running.current) return
    running.current = true
    setBusy(name); setError('')
    try { await work() } catch (problem) { setError(problem instanceof ApiError ? Object.values(problem.fields)[0] ?? problem.message : 'Something went wrong. Please try again.') }
    running.current = false
    setBusy(null)
  }
  return { busy, error, run }
}
