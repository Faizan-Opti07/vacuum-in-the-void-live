import { Router } from 'express'
import { z } from 'zod'
import { bearerToken, parseBody, rateLimit, requireUser } from '../../lib/http.js'
import { isCountry, isRegionOf } from '../../lib/regions.js'
import { save } from '../../lib/store.js'
import {
  confirmPassword, createSession, createUser, deleteUser, endSession, publicUser, recoverAccount, replaceRecoveryCode, setPassword, verifyLogin,
} from './accounts.js'

/**
 * /register, /login and /me use the same rules and response shapes as the team backend
 * (server/routes/authRoutes.js), so the website works against either one.
 * Everything else here is an extra that only this API has.
 */
const email = z.string().trim().toLowerCase().pipe(z.string().email('Enter a valid email address').max(100))
const newPassword = z.string().min(8, 'At least 8 characters').max(72, 'At most 72 characters')
const currentPassword = z.string().min(1, 'Enter your password').max(200)

const registerSchema = z.object({
  username: z.string().trim().min(3, 'At least 3 characters').max(50, 'At most 50 characters').regex(/^[a-zA-Z0-9_]+$/, 'Only letters, numbers and underscore'),
  email,
  password: newPassword,
  timezone_offset: z.number().int().min(-720).max(840).optional(),
})
const loginSchema = z.object({ email, password: currentPassword })
const recoverSchema = z.object({ email, recovery_code: z.string().trim().min(1, 'Enter your recovery code').max(60), password: newPassword })

const profileSchema = z.object({
  show_on_leaderboard: z.boolean(),
  country: z.string().refine(isCountry, 'Choose a country from the list').nullable(),
  region: z.string().nullable(),
}).partial()

const limiter = rateLimit(10, 'Too many login attempts, wait a minute and try again.')

export const authRoutes = Router()

authRoutes.post('/register', limiter, async (request, response) => {
  const body = parseBody(registerSchema, request, response)
  if (!body) return
  const result = await createUser(body)
  if ('conflict' in result) {
    response.status(409).json({ success: false, message: result.conflict === 'email' ? 'Email already registered' : 'Username already taken' })
    return
  }
  response.status(201).json({ success: true, message: 'Account created.', data: { user: publicUser(result.user), token: createSession(result.user.user_id), recovery_code: result.recoveryCode } })
})

authRoutes.post('/login', limiter, async (request, response) => {
  const body = parseBody(loginSchema, request, response)
  if (!body) return
  const user = await verifyLogin(body.email, body.password)
  if (!user) {
    // Same message for a wrong email and a wrong password, so accounts cannot be discovered.
    response.status(401).json({ success: false, message: 'Invalid email or password' })
    return
  }
  response.json({ success: true, data: { user: publicUser(user), token: createSession(user.user_id) } })
})

authRoutes.post('/recover', limiter, async (request, response) => {
  const body = parseBody(recoverSchema, request, response)
  if (!body) return
  const result = await recoverAccount(body.email, body.recovery_code, body.password)
  if (!result) {
    response.status(401).json({ success: false, message: 'That email and recovery code do not match' })
    return
  }
  response.json({ success: true, data: { user: publicUser(result.user), token: createSession(result.user.user_id), recovery_code: result.recoveryCode } })
})

authRoutes.post('/logout', (request, response) => {
  const token = bearerToken(request)
  if (token) endSession(token)
  response.json({ success: true, data: {} })
})

authRoutes.get('/me', (request, response) => {
  const user = requireUser(request, response)
  if (user) response.json({ success: true, data: publicUser(user) })
})

authRoutes.patch('/me', (request, response) => {
  const user = requireUser(request, response)
  const body = user && parseBody(profileSchema, request, response)
  if (!user || !body) return
  const country = body.country === undefined ? user.country : body.country
  // A new country drops the old region, unless a fitting one came along with it.
  const region = body.region === undefined ? (country === user.country ? user.region : null) : body.region
  if (region !== null && !isRegionOf(country, region)) {
    response.status(400).json({ success: false, message: 'Validation failed', errors: [{ field: 'region', message: 'That region is not in your country' }] })
    return
  }
  user.show_on_leaderboard = body.show_on_leaderboard ?? user.show_on_leaderboard
  user.country = country
  user.region = region
  save()
  response.json({ success: true, data: publicUser(user) })
})

authRoutes.post('/password', limiter, async (request, response) => {
  const user = requireUser(request, response)
  const body = user && parseBody(z.object({ current_password: currentPassword, password: newPassword }), request, response)
  if (!user || !body) return
  if (!await confirmPassword(user, body.current_password)) {
    response.status(400).json({ success: false, message: 'Validation failed', errors: [{ field: 'current_password', message: 'That is not your current password' }] })
    return
  }
  await setPassword(user, body.password)
  response.json({ success: true, data: { user: publicUser(user), token: createSession(user.user_id) } })
})

authRoutes.post('/recovery-code', limiter, async (request, response) => {
  const user = requireUser(request, response)
  const body = user && parseBody(z.object({ password: currentPassword }), request, response)
  if (!user || !body) return
  if (!await confirmPassword(user, body.password)) {
    response.status(400).json({ success: false, message: 'Validation failed', errors: [{ field: 'password', message: 'That is not your password' }] })
    return
  }
  response.json({ success: true, data: { recovery_code: replaceRecoveryCode(user) } })
})

authRoutes.delete('/me', limiter, async (request, response) => {
  const user = requireUser(request, response)
  const body = user && parseBody(z.object({ password: currentPassword }), request, response)
  if (!user || !body) return
  if (!await confirmPassword(user, body.password)) {
    response.status(400).json({ success: false, message: 'Validation failed', errors: [{ field: 'password', message: 'That is not your password' }] })
    return
  }
  deleteUser(user)
  response.json({ success: true, data: {} })
})
