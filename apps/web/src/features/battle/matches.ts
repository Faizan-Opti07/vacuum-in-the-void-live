import { api } from '@/shared/api'
import type { Level } from './computer'
import type { BlueMove, RedMove, Side } from './rules'

export interface SavedMatch {
  id: string
  side: Side
  /** Null when the computer was on the other side. */
  opponent: string | null
  level: Level | null
  winner: Side
  reason: 'data' | 'time' | 'gave-up'
  rounds: number
  stolen_gb: number
  moves: Array<[RedMove, BlueMove]>
  played_at: string
}
export interface History { played: number; won: number; matches: SavedMatch[] }
export const loadHistory = (token: string) => api<History>('/battles', { token })
export const saveMatch = (token: string, match: { id: string; side: Side; level: Level; moves: Array<[RedMove, BlueMove]>; gave_up: boolean }) => api('/battles', { method: 'POST', token, body: match })
