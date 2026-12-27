/**
 * Everything a learner has done, as one plain object.
 * The API stores the same shape (apps/api/src/features/progress/merge.ts).
 */
export interface LabEntry {
  completed: number[]
  answered: boolean
  /** The room was fully finished at least once, so its XP survives a replay. */
  earned: boolean
  updatedAt: number
}
export interface LessonEntry { step: number; done: boolean; updatedAt: number }
export interface CaseEntry { solved: string[]; done: boolean; updatedAt: number }
/** What a learner wrote in a lab guide, and how far each task is open. */
export interface GuideEntry { tried: string[]; nudge: boolean[]; answer: boolean[]; updatedAt: number }
export interface ProgressDocument {
  labs: Record<string, LabEntry>
  lessons: Record<string, LessonEntry>
  cases: Record<string, CaseEntry>
  guides: Record<string, GuideEntry>
  /** When this person first agreed to the ethics rules, or 0. */
  pledgedAt: number
  /** Steps finished per local calendar day, keyed YYYY-MM-DD. */
  activity: Record<string, number>
}

export const emptyProgress = (): ProgressDocument => ({ labs: {}, lessons: {}, cases: {}, guides: {}, pledgedAt: 0, activity: {} })

function newest<T extends { updatedAt: number }>(a: Record<string, T>, b: Record<string, T>) {
  const merged = { ...a }
  for (const [id, entry] of Object.entries(b)) if (!merged[id] || entry.updatedAt > merged[id].updatedAt) merged[id] = entry
  return merged
}

/** The newest version of each room, lesson, case and guide wins. An older server does not know guides and the pledge. */
export function mergeProgress(a: ProgressDocument, b: ProgressDocument): ProgressDocument {
  const activity = { ...a.activity }
  for (const [day, count] of Object.entries(b.activity)) activity[day] = Math.max(activity[day] ?? 0, count)
  return { labs: newest(a.labs, b.labs), lessons: newest(a.lessons, b.lessons), cases: newest(a.cases, b.cases), guides: newest(a.guides, b.guides ?? {}), pledgedAt: Math.min(a.pledgedAt || b.pledgedAt || 0, b.pledgedAt || a.pledgedAt || 0), activity }
}

/** Reads the one-key-per-room format used before progress became a single document. */
export function readLegacyProgress(read: (name: string) => string | null, slugs: string[], now: number): ProgressDocument {
  const progress = emptyProgress()
  const parse = (name: string): unknown => { try { return JSON.parse(read(name) ?? 'null') } catch { return null } }
  for (const slug of slugs) {
    const old = parse(`lab:${slug}`) as Partial<LabEntry> | null
    if (!old || !Array.isArray(old.completed)) continue
    const completed = [...new Set(old.completed)].filter(value => Number.isInteger(value) && value >= 0 && value < 5)
    progress.labs[slug] = { completed, answered: old.answered === true, earned: old.earned === true || completed.length === 5, updatedAt: now }
  }
  const activity = parse('activity')
  if (activity && typeof activity === 'object') {
    for (const [day, count] of Object.entries(activity)) if (/^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isInteger(count)) progress.activity[day] = Math.min(1000, count as number)
  }
  return progress
}
