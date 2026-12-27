import { useCallback, useLayoutEffect, useReducer, useRef } from 'react'
import { useTeam } from './TeamProvider'

export interface About {
  /** The learner's own action. */
  mine: boolean
  /** The user id of whoever did it. Empty when working alone. */
  who: string
  /** The name of the teammate who did it. Empty for one's own actions and when working alone. */
  by: string
  /** False for actions that happened before this page was opened: no animations for those. */
  live: boolean
}

/**
 * Actions that both learners of a team room see. Alone, `handle` runs at once.
 * In a room the server decides the order and `handle` runs in both browsers, also for everything that happened earlier.
 * What arrives was written by another browser, so `handle` must check it.
 */
export function useSharedActions(channel: string, handle: (body: Record<string, unknown>, about: About) => void) {
  const { session, state } = useTeam()
  const latest = useRef(handle)
  latest.current = handle
  const done = useRef<{ session: unknown; run: number; seq: number }>({ session: null, run: 0, seq: 0 })
  const members = state?.members

  // Runs after every change of the room, before the browser paints. Steps that were handled before are skipped.
  useLayoutEffect(() => {
    if (!session || !state) return
    if (done.current.session !== session || done.current.run !== state.run) done.current = { session, run: state.run, seq: 0 }
    let from = session.steps.length
    while (from > 0 && session.steps[from - 1].seq > done.current.seq) from -= 1
    for (const step of session.steps.slice(from)) {
      done.current.seq = step.seq
      if (step.ch !== channel) continue
      const mine = step.by === session.me
      latest.current(step.body, { mine, who: step.by, by: mine ? '' : members?.find(item => item.id === step.by)?.name ?? 'Your teammate', live: step.seq > session.joinedAt })
    }
  }, [session, state, channel, members])

  return useCallback((body: Record<string, unknown>, key?: string) => {
    if (session) session.send(channel, body, key)
    else latest.current(body, { mine: true, who: '', by: '', live: true })
  }, [session, channel])
}

/**
 * Like useReducer, but shared in a team room. `reduce` must be pure and give the same result in both browsers.
 * `read` checks an action that came from outside and returns null for a wrong one.
 * `after` runs once per action, in order: for finished tasks and animations.
 */
export function useSharedReducer<S, A extends object>({ channel, start, reduce, read, after }: {
  channel: string
  start: () => S
  reduce: (state: S, action: A) => S
  read: (body: Record<string, unknown>) => A | null
  after?: (action: A, state: S, about: About, before: S) => void
}): [S, (action: A, key?: string) => void] {
  const { session } = useTeam()
  const [, refresh] = useReducer((count: number) => count + 1, 0)
  const confirmed = useRef<{ state: S } | null>(null)
  confirmed.current ??= { state: start() }
  const box = confirmed.current
  const send = useSharedActions(channel, (body, about) => {
    const action = read(body)
    if (!action) return
    const before = box.state
    box.state = reduce(before, action)
    after?.(action, box.state, about, before)
    refresh()
  })
  // The learner's own actions show at once. If the teammate was faster, the server's order wins a moment later.
  let view = box.state
  for (const step of session?.waiting ?? []) {
    const action = step.ch === channel ? read(step.body) : null
    if (action) view = reduce(view, action)
  }
  return [view, send as (action: A, key?: string) => void]
}
