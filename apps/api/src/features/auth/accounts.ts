import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { save, store, type PublicUser, type StoredUser } from '../../lib/store.js'

const SESSION_MS = 24 * 60 * 60 * 1000
// No 0/O, 1/I/L or U, so a code copied by hand is hard to misread.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'
const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

export const publicUser = ({ password_hash: _password, recovery_hash: _recovery, ...user }: StoredUser): PublicUser => user

async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await scryptAsync(password, salt, 64)).toString('hex')}`
}

async function passwordMatches(password: string, stored: string) {
  const [salt = '', hash = ''] = stored.split(':')
  return timingSafeEqual(await scryptAsync(password, Buffer.from(salt, 'hex'), 64), Buffer.from(hash, 'hex'))
}

// Compared against when the email is unknown, so both failures take the same time.
const decoyHash = hashPassword(randomUUID())

/* Recovery codes: 20 random characters (about 98 bits), shown once and stored only as a hash. */
const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '')

function newRecoveryCode(user: StoredUser) {
  const letters = Array.from({ length: 20 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
  user.recovery_hash = sha256(letters)
  return letters.match(/.{5}/g)!.join('-')
}

export type RegisterResult = { user: StoredUser; recoveryCode: string } | { conflict: 'email' | 'username' }

export async function createUser(input: { username: string; email: string; password: string; timezone_offset?: number }): Promise<RegisterResult> {
  const password_hash = await hashPassword(input.password)
  // Checked after the await so two simultaneous sign-ups cannot both pass.
  if (store.users.some(user => user.email === input.email)) return { conflict: 'email' }
  if (store.users.some(user => user.username.toLowerCase() === input.username.toLowerCase())) return { conflict: 'username' }
  const user: StoredUser = {
    user_id: randomUUID(), username: input.username, email: input.email, role: 'student',
    timezone_offset: input.timezone_offset ?? 0, unlocked_tier: 'beginner', lifetime_xp: 0, streak_count: 0,
    created_at: new Date().toISOString(), show_on_leaderboard: false, country: null, region: null, password_hash,
  }
  const recoveryCode = newRecoveryCode(user)
  store.users.push(user)
  save()
  return { user, recoveryCode }
}

export async function verifyLogin(email: string, password: string): Promise<StoredUser | null> {
  const user = store.users.find(item => item.email === email)
  const matches = await passwordMatches(password, user?.password_hash ?? await decoyHash)
  return user && matches ? user : null
}

export const confirmPassword = (user: StoredUser, password: string) => passwordMatches(password, user.password_hash)

export function createSession(userId: string) {
  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  store.sessions = store.sessions.filter(session => session.expires_at > now)
  store.sessions.push({ token_hash: sha256(token), user_id: userId, expires_at: now + SESSION_MS })
  save()
  return token
}

export function userForToken(token: string): StoredUser | null {
  const hash = sha256(token)
  const session = store.sessions.find(item => item.token_hash === hash && item.expires_at > Date.now())
  return (session && store.users.find(item => item.user_id === session.user_id)) ?? null
}

export function endSession(token: string) {
  const hash = sha256(token)
  store.sessions = store.sessions.filter(session => session.token_hash !== hash)
  save()
}

/** Changing a password signs out every device, in case the old one had leaked. */
export async function setPassword(user: StoredUser, password: string) {
  user.password_hash = await hashPassword(password)
  store.sessions = store.sessions.filter(session => session.user_id !== user.user_id)
  save()
}

export function replaceRecoveryCode(user: StoredUser) {
  const code = newRecoveryCode(user)
  save()
  return code
}

/** Sets a new password if the code is right. The code is used up and a new one is returned. */
export async function recoverAccount(email: string, code: string, password: string): Promise<{ user: StoredUser; recoveryCode: string } | null> {
  const user = store.users.find(item => item.email === email)
  const given = Buffer.from(sha256(normalizeCode(code)), 'hex')
  const expected = Buffer.from(user?.recovery_hash ?? sha256(randomUUID()), 'hex')
  if (!timingSafeEqual(given, expected) || !user) return null
  const recoveryCode = newRecoveryCode(user) // Before the await, so one code can never be used twice.
  await setPassword(user, password)
  return { user, recoveryCode }
}

/** Removes the account and everything stored about it. */
export function deleteUser(user: StoredUser) {
  store.users = store.users.filter(item => item.user_id !== user.user_id)
  store.sessions = store.sessions.filter(session => session.user_id !== user.user_id)
  delete store.progress[user.user_id]
  save()
}
