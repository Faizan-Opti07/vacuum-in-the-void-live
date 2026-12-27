import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { userForToken } from '../features/auth/accounts.js'
import type { StoredUser } from './store.js'

/** Validated body, or null after a 400 has been sent. */
export function parseBody<T>(schema: z.ZodType<T>, request: Request, response: Response): T | null {
  const result = schema.safeParse(request.body)
  if (result.success) return result.data
  response.status(400).json({
    success: false,
    message: 'Validation failed',
    errors: result.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })),
  })
  return null
}

export function bearerToken(request: Request) {
  const [scheme, token] = (request.headers.authorization ?? '').split(' ')
  return scheme === 'Bearer' && token ? token : null
}

/** The signed-in user, or null after a 401 has been sent. */
export function requireUser(request: Request, response: Response): StoredUser | null {
  const token = bearerToken(request)
  const user = token ? userForToken(token) : null
  if (!user) response.status(401).json({ success: false, message: 'Please log in again' })
  return user
}

/** At most `max` requests per minute per IP. Each limiter counts separately. */
export function rateLimit(max: number, message: string) {
  const windowMs = 60_000
  const attempts = new Map<string, { count: number; resetAt: number }>()
  return (request: Request, response: Response, next: NextFunction) => {
    const now = Date.now()
    for (const [ip, entry] of attempts) if (entry.resetAt <= now) attempts.delete(ip)
    const key = request.ip ?? 'unknown'
    const entry = attempts.get(key) ?? { count: 0, resetAt: now + windowMs }
    entry.count += 1
    attempts.set(key, entry)
    if (entry.count > max) {
      response.setHeader('Retry-After', Math.ceil((entry.resetAt - now) / 1000))
      response.status(429).json({ success: false, message })
      return
    }
    next()
  }
}
