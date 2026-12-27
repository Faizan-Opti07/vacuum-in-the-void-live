import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { ProgressDocument } from '../features/progress/merge.js'
import { environment } from './config.js'

/**
 * Local data for development: one JSON file, no database needed.
 * Passwords are salted scrypt hashes; session tokens and recovery codes are SHA-256 hashes.
 */
export interface PublicUser {
  user_id: string
  username: string
  email: string
  role: 'student'
  timezone_offset: number
  unlocked_tier: 'beginner'
  lifetime_xp: number
  streak_count: number
  created_at: string
  /** Off until the learner turns it on: other people can only see you if you choose to be seen. */
  show_on_leaderboard: boolean
  /** Chosen by the learner, never detected. Codes from packages/shared/regions.json. */
  country: string | null
  region: string | null
}
export interface StoredUser extends PublicUser { password_hash: string; recovery_hash?: string }
interface StoredSession { token_hash: string; user_id: string; expires_at: number }
interface StoreData { users: StoredUser[]; sessions: StoredSession[]; progress: Record<string, ProgressDocument> }

function load(): StoreData {
  let raw: string
  try {
    raw = readFileSync(environment.AUTH_DATA_FILE, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { users: [], sessions: [], progress: {} }
    throw error
  }
  // A damaged file must stop the server; carrying on would overwrite every account.
  const parsed = JSON.parse(raw) as StoreData
  // Files written by earlier versions have no progress, leaderboard choice or country.
  return { ...parsed, progress: parsed.progress ?? {}, users: parsed.users.map(user => ({ ...user, show_on_leaderboard: user.show_on_leaderboard ?? false, country: user.country ?? null, region: user.region ?? null })) }
}

export const store = load()

export function save() {
  const file = environment.AUTH_DATA_FILE
  mkdirSync(dirname(file), { recursive: true })
  // Write beside the real file, then swap, so a crash never leaves half a file.
  writeFileSync(`${file}.tmp`, JSON.stringify(store, null, 2), { mode: 0o600 })
  renameSync(`${file}.tmp`, file)
}
