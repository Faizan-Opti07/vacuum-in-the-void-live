import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useAuth } from '@/features/auth/AuthProvider'
import { dial, saveRoom, savedRoom } from './connect'
import { ask, TeamError, TeamSession, type RoomView, type TeamState } from './session'

interface Team {
  /** Null when the learner works alone. */
  session: TeamSession | null
  state: TeamState | null
  busy: boolean
  /** A message about a room that could not be opened or has just closed. */
  notice: string
  open: () => Promise<void>
  leave: () => Promise<void>
}
const TeamContext = createContext<Team | null>(null)

const reasons: Record<string, string> = {
  left: '', removed: 'The host took you out of the team room. You can go on alone.', 'other-tab': 'You opened this room in another tab, so it stopped here.',
  time: 'The team room was closed because it was open for a long time.', gone: 'The team room is closed.', session: 'Your session has ended. Sign in again to use team rooms.',
}
const nothing = () => () => undefined

/** Holds the team room of one lab. It lives as long as the lab page. */
export function TeamProvider({ lab, children }: { lab: string; children: ReactNode }) {
  const { user, token } = useAuth()
  const [session, setSession] = useState<TeamSession | null>(null)
  const [busy, setBusy] = useState(() => { const saved = savedRoom(); return saved?.lab === lab && saved.user === user?.user_id })
  const [notice, setNotice] = useState('')
  const alive = useRef(0)
  const current = useRef<TeamSession | null>(null)
  const state = useSyncExternalStore(session?.subscribe ?? nothing, () => session?.state ?? null)

  const enter = useCallback(async (event: 'room:create' | 'room:resume', data: unknown) => {
    if (!user || !token) return
    const turn = alive.current
    setBusy(true); setNotice('')
    try {
      const wire = await dial(token)
      if (turn !== alive.current) { wire.disconnect(); return }
      let view: RoomView
      try { view = await ask<RoomView>(wire, event, data) } catch (error) { wire.disconnect(); throw error }
      if (turn !== alive.current) { wire.disconnect(); return }
      saveRoom({ room: view.room, lab, user: user.user_id })
      current.current = new TeamSession(wire, user.user_id, view)
      setSession(current.current)
    } catch (error) {
      if (turn !== alive.current) return
      if (error instanceof TeamError && error.code === 'gone') saveRoom(null)
      setNotice(error instanceof TeamError ? error.message : 'The team room could not be opened. Please try again.')
    }
    setBusy(false)
  }, [user, token, lab])

  // Back into the room after a reload, or after accepting an invite.
  const signedIn = user?.user_id
  const start = useRef(enter)
  start.current = enter
  useEffect(() => {
    const saved = savedRoom()
    if (saved?.lab === lab && saved.user === signedIn) void start.current('room:resume', { room: saved.room })
    return () => { alive.current += 1; current.current?.drop(); current.current = null }
  }, [lab, signedIn])

  // A closed room is put away, and the learner goes on alone.
  useEffect(() => {
    if (!session || state?.status !== 'closed') return
    if (state.reason !== 'other-tab') saveRoom(null)
    setNotice(reasons[state.reason] ?? reasons.gone)
    current.current = null
    setSession(null)
  }, [session, state?.status, state?.reason])

  const value = useMemo<Team>(() => ({
    session, state, busy, notice,
    open: () => enter('room:create', { lab }),
    leave: async () => { await session?.leave() },
  }), [session, state, busy, notice, enter, lab])
  return <TeamContext value={value}>{children}</TeamContext>
}

export function useTeam() {
  const team = use(TeamContext)
  if (!team) throw new Error('useTeam must be used inside TeamProvider')
  return team
}
