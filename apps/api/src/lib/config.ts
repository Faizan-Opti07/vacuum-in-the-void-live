import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { z } from 'zod'

// The .env file lives in the repo root, but npm runs this workspace from apps/api.
dotenv.config({ path: fileURLToPath(new URL('../../../../.env', import.meta.url)), quiet: true })

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1).optional(),
  WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
  AUTH_DATA_FILE: z.string().min(1).default(fileURLToPath(new URL('../../.data/auth.json', import.meta.url))),
})

export const environment = environmentSchema.parse(process.env)
