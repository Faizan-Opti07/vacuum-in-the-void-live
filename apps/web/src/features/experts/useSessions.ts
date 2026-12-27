import { useEffect } from 'react'
import { useAuth } from '@/features/auth/AuthProvider'
import { useServerData } from '@/shared/useServerData'
import type { LiveSession } from './experts'

const REFRESH_MS = 45000
/** Live and planned sessions. Asks again now and then, so "live" appears by itself. */
export function useSessions() {
  const { token } = useAuth()
  const [sessions, reload] = useServerData<LiveSession[]>('/experts/sessions', token)
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden) reload() }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [reload])
  return [sessions, reload] as const
}
