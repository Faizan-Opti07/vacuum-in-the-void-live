import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import morgan from 'morgan'
import { authRoutes } from './features/auth/routes.js'
import { leaderboardRoutes, progressRoutes } from './features/progress/routes.js'
import { environment } from './lib/config.js'
import { databaseStatus } from './lib/database.js'

export function createApp() {
  const app = express()

  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cors({ origin: environment.WEB_ORIGIN }))
  app.use(express.json({ limit: '300kb' }))
  if (environment.NODE_ENV !== 'test') app.use(morgan(environment.NODE_ENV === 'production' ? 'combined' : 'dev'))

  app.get('/api/health', async (_request, response) => {
    response.json({ status: 'ok', service: 'vacuum-api', database: await databaseStatus(), timestamp: new Date().toISOString() })
  })
  app.use('/api/auth', authRoutes)
  app.use('/api/progress', progressRoutes)
  app.use('/api/leaderboard', leaderboardRoutes)

  app.use((_request, response) => {
    response.status(404).json({ success: false, message: 'Route not found' })
  })

  app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    // Body-parser errors (malformed JSON, body too large) are the client's fault, not a server crash.
    const status = (error as { status?: unknown } | null)?.status
    if (typeof status === 'number' && status >= 400 && status < 500) {
      response.status(status).json({ success: false, message: 'Invalid request' })
      return
    }
    console.error(error)
    response.status(500).json({ success: false, message: 'Internal server error' })
  })

  return app
}
