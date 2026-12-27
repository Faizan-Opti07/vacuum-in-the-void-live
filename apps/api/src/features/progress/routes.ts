import { Router } from 'express'
import { parseBody, requireUser } from '../../lib/http.js'
import { save, store } from '../../lib/store.js'
import { emptyProgress, mergeProgress, progressSchema, totalXp } from './merge.js'

export const progressRoutes = Router()

/** Send what this device has, get back the combined result. */
progressRoutes.put('/', (request, response) => {
  const user = requireUser(request, response)
  const body = user && parseBody(progressSchema, request, response)
  if (!user || !body) return
  const merged = mergeProgress(store.progress[user.user_id] ?? emptyProgress(), body)
  store.progress[user.user_id] = merged
  user.lifetime_xp = totalXp(merged)
  save()
  response.json({ success: true, data: merged })
})

export const leaderboardRoutes = Router()

/** Only learners who switched it on. No emails or ids leave the server. */
const listed = (country?: string, region?: string) => store.users.filter(user => user.show_on_leaderboard && (!country || user.country === country) && (!region || user.region === region))
const text = (value: unknown) => typeof value === 'string' && value ? value : undefined

/** The best 50 of the world, of ?country=PK or of ?country=PK&region=PK-PB. */
leaderboardRoutes.get('/', (request, response) => {
  const rows = listed(text(request.query.country), text(request.query.region))
    .map(user => ({
      username: user.username, xp: user.lifetime_xp, country: user.country, region: user.region,
      rooms: Object.values(store.progress[user.user_id]?.labs ?? {}).filter(lab => lab.earned).length,
    }))
    .sort((a, b) => b.xp - a.xp || a.username.localeCompare(b.username))
    .slice(0, 50)
  response.json({ success: true, data: rows })
})

/** Countries against each other, or with ?country=PK the regions of that country. */
leaderboardRoutes.get('/areas', (request, response) => {
  const country = text(request.query.country)
  const areas = new Map<string, { code: string; learners: number; xp: number }>()
  for (const user of listed(country)) {
    const code = country ? user.region : user.country
    if (!code) continue
    const area = areas.get(code) ?? { code, learners: 0, xp: 0 }
    area.learners += 1
    area.xp += user.lifetime_xp
    areas.set(code, area)
  }
  response.json({ success: true, data: [...areas.values()].sort((a, b) => b.xp - a.xp || a.code.localeCompare(b.code)) })
})
