import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { claimGuestProgress, forgetProgress, setProgressOwner } from '@/features/progress/progressStore'
import { startSync } from '@/features/progress/sync'
import { api, ApiError } from '@/shared/api'

export interface User {
  user_id: string
  username: string
  email: string
  role: string
  created_at: string
  /** Missing when the server has no leaderboard. */
  show_on_leaderboard?: boolean
  /** Chosen by the learner for the regional leaderboard; null when not given. */
  country?: string | null
  region?: string | null
}
export type ProfileChange = Partial<Pick<User, 'show_on_leaderboard' | 'country' | 'region'>>
interface Session { token: string; user: User }
type SessionResponse = Session & { recovery_code?: string }

interface AuthContextValue {
  user: User | null
  /** For calls that need the account. Null when signed out. */
  token: string | null
  /** A new recovery code that still has to be shown to the learner. It is never stored in the browser. */
  recoveryCode: string | null
  dismissRecoveryCode: () => void
  login: (input: { email: string; password: string; remember: boolean }) => Promise<void>
  register: (input: { username: string; email: string; password: string }) => Promise<void>
  recover: (input: { email: string; recoveryCode: string; password: string }) => Promise<void>
  logout: () => void
  changePassword: (input: { current: string; password: string }) => Promise<void>
  newRecoveryCode: (password: string) => Promise<string>
  updateProfile: (change: ProfileChange) => Promise<void>
  deleteAccount: (password: string) => Promise<void>
}

const STORAGE_KEY = 'vitv-session'

function readSession(): Session | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? window.sessionStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) as Partial<Session> : null
    return parsed?.token && parsed.user?.user_id && parsed.user.username ? parsed as Session : null
  } catch { return null }
}

const isRemembered = () => { try { return window.sessionStorage.getItem(STORAGE_KEY) === null } catch { return true } }

function writeSession(session: Session | null, remember: boolean) {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
    window.sessionStorage.removeItem(STORAGE_KEY)
    if (session) (remember ? window.localStorage : window.sessionStorage).setItem(STORAGE_KEY, JSON.stringify(session))
  } catch { /* Storage unavailable: the session lasts until the tab reloads. */ }
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => {
    const stored = readSession()
    setProgressOwner(stored?.user.user_id ?? null)
    return stored
  })
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null)

  const apply = useCallback((next: Session | null, remember = isRemembered()) => {
    writeSession(next && { token: next.token, user: next.user }, remember)
    setProgressOwner(next?.user.user_id ?? null)
    setSession(next)
  }, [])

  // Drop a session the server no longer accepts. If the server is simply down, stay signed in.
  const token = session?.token
  const userId = session?.user.user_id
  useEffect(() => {
    if (!token || !userId) return
    const controller = new AbortController()
    // Also picks up settings changed on another device.
    api<User>('/auth/me', { token, signal: controller.signal }).then(fresh => { if (!controller.signal.aborted) setSession(old => old && { ...old, user: fresh }) }).catch((error: unknown) => {
      if (!controller.signal.aborted && error instanceof ApiError && error.status === 401) apply(null)
    })
    const stopSync = startSync(userId, token)
    return () => { controller.abort(); stopSync() }
  }, [token, userId, apply])

  const value = useMemo<AuthContextValue>(() => ({
    user: session?.user ?? null,
    token: token ?? null,
    recoveryCode,
    dismissRecoveryCode() { setRecoveryCode(null) },
    async login({ email, password, remember }) { apply(await api<Session>('/auth/login', { method: 'POST', body: { email, password } }), remember) },
    async register(input) {
      const next = await api<SessionResponse>('/auth/register', { method: 'POST', body: { ...input, timezone_offset: -new Date().getTimezoneOffset() } })
      claimGuestProgress(next.user.user_id)
      setRecoveryCode(next.recovery_code ?? null)
      apply(next, true)
    },
    async recover({ email, recoveryCode: code, password }) {
      const next = await api<SessionResponse>('/auth/recover', { method: 'POST', body: { email, recovery_code: code, password } })
      setRecoveryCode(next.recovery_code ?? null)
      apply(next, true)
    },
    logout() {
      // Best effort: the session also expires on its own if the server is down.
      if (token) void api('/auth/logout', { method: 'POST', body: {}, token }).catch(() => undefined)
      setRecoveryCode(null)
      apply(null)
    },
    async changePassword({ current, password }) { apply(await api<Session>('/auth/password', { method: 'POST', body: { current_password: current, password }, token })) },
    async newRecoveryCode(password) { return (await api<{ recovery_code: string }>('/auth/recovery-code', { method: 'POST', body: { password }, token })).recovery_code },
    async updateProfile(change) {
      const user = await api<User>('/auth/me', { method: 'PATCH', body: change, token })
      if (token) apply({ token, user })
    },
    async deleteAccount(password) {
      await api('/auth/me', { method: 'DELETE', body: { password }, token })
      if (userId) forgetProgress(userId)
      apply(null)
    },
  }), [session, token, userId, recoveryCode, apply])

  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth() {
  const value = use(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
