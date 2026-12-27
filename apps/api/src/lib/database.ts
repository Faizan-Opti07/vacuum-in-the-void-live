import { Pool } from 'pg'
import { environment } from './config.js'

export const database = environment.DATABASE_URL
  ? new Pool({
      connectionString: environment.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 3_000,
    })
  : null

export async function databaseStatus(): Promise<'connected' | 'not-configured' | 'unavailable'> {
  if (!database) return 'not-configured'

  try {
    await database.query('select 1')
    return 'connected'
  } catch {
    return 'unavailable'
  }
}
