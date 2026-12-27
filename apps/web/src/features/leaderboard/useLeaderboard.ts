import { useEffect, useState } from 'react'
import { api, ApiError } from '@/shared/api'

/** `country` and `region` are missing when the server does not store them. */
export interface LeaderboardRow { username: string; xp: number; rooms: number; country?: string | null; region?: string | null }
export interface AreaRow { code: string; learners: number; xp: number }
export type Loaded<T> = { state: 'loading' } | { state: 'unavailable' } | { state: 'ready'; rows: T[] }

function useRows<T>(path: string): Loaded<T> {
  const [loaded, setLoaded] = useState<{ path: string; result: Loaded<T> } | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    api<T[]>(path, { signal: controller.signal })
      .then(rows => setLoaded({ path, result: { state: 'ready', rows } }))
      .catch((error: unknown) => { if (!controller.signal.aborted && error instanceof ApiError) setLoaded({ path, result: { state: 'unavailable' } }) })
    return () => controller.abort()
  }, [path])
  // Rows of the previous choice must never appear under the new heading.
  return loaded?.path === path ? loaded.result : { state: 'loading' }
}

function query(country?: string, region?: string) {
  const text = new URLSearchParams({ ...(country && { country }), ...(country && region && { region }) }).toString()
  return text && `?${text}`
}

/** The best learners of the world, a country or a region. */
export const useLeaderboard = (country?: string, region?: string) => useRows<LeaderboardRow>(`/leaderboard${query(country, region)}`)
/** Countries against each other, or the regions of one country. */
export const useAreas = (country?: string) => useRows<AreaRow>(`/leaderboard/areas${query(country)}`)
