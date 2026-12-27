import { createRequire } from 'node:module'
import { z } from 'zod'

/** The one XP table, shared with the website. */
const xp = createRequire(import.meta.url)('@vacuum/shared/xp.json') as Record<'labs' | 'lessons' | 'cases', Record<string, number>>

const stamp = z.number().int().nonnegative()
const known = (group: keyof typeof xp) => z.string().refine(id => Object.hasOwn(xp[group], id), 'Unknown id')

export const progressSchema = z.object({
  labs: z.record(known('labs'), z.object({ completed: z.array(z.number().int().min(0).max(4)).max(5), answered: z.boolean(), earned: z.boolean(), updatedAt: stamp })),
  lessons: z.record(known('lessons'), z.object({ step: z.number().int().min(0).max(50), done: z.boolean(), updatedAt: stamp })),
  cases: z.record(known('cases'), z.object({ solved: z.array(z.string().max(40)).max(12), done: z.boolean(), updatedAt: stamp })),
  guides: z.record(known('labs'), z.object({ tried: z.array(z.string().max(600)).length(3), nudge: z.array(z.boolean()).length(3), answer: z.array(z.boolean()).length(3), updatedAt: stamp })).default({}),
  pledgedAt: stamp.default(0),
  activity: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.number().int().min(0).max(1000)),
})
export type ProgressDocument = z.infer<typeof progressSchema>

export const emptyProgress = (): ProgressDocument => ({ labs: {}, lessons: {}, cases: {}, guides: {}, pledgedAt: 0, activity: {} })

function newest<T extends { updatedAt: number }>(a: Record<string, T>, b: Record<string, T>) {
  const merged = { ...a }
  for (const [id, entry] of Object.entries(b)) if (!merged[id] || entry.updatedAt > merged[id].updatedAt) merged[id] = entry
  return merged
}

/** The newest version of each room, lesson and case wins, so two devices never undo each other's work. */
export function mergeProgress(a: ProgressDocument, b: ProgressDocument): ProgressDocument {
  const activity = { ...a.activity }
  for (const [day, count] of Object.entries(b.activity)) activity[day] = Math.max(activity[day] ?? 0, count)
  // A year is plenty for streaks and charts, and keeps the file small.
  const recent = Object.fromEntries(Object.entries(activity).sort(([x], [y]) => y.localeCompare(x)).slice(0, 366))
  const pledges = [a.pledgedAt, b.pledgedAt].filter(Boolean) // The first time counts. Files saved before this existed have none.
  return {
    labs: newest(a.labs, b.labs), lessons: newest(a.lessons, b.lessons), cases: newest(a.cases, b.cases),
    guides: newest(a.guides ?? {}, b.guides ?? {}), pledgedAt: pledges.length ? Math.min(...pledges, Date.now()) : 0, activity: recent,
  }
}

export function totalXp(progress: ProgressDocument) {
  const sum = (group: keyof typeof xp, ids: string[]) => ids.reduce((total, id) => total + (xp[group][id] ?? 0), 0)
  return sum('labs', Object.keys(progress.labs).filter(id => progress.labs[id]!.earned))
    + sum('lessons', Object.keys(progress.lessons).filter(id => progress.lessons[id]!.done))
    + sum('cases', Object.keys(progress.cases).filter(id => progress.cases[id]!.done))
}
