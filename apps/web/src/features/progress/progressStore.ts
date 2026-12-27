import { useSelector } from 'react-redux'
import xp from '@vacuum/shared/xp.json'
import { labCategories, labs, type Lab, type LabCategory } from '@/features/labs/catalog/labs'
import { emptyProgress, mergeProgress, readLegacyProgress, type CaseEntry, type GuideEntry, type LabEntry, type LessonEntry, type ProgressDocument } from './progressDocument'
import { createProgressStore, progressActions, type RootState } from './progressSlice'

/** Intro, three hands-on tasks and the knowledge check. */
export const LAB_TASK_COUNT = 5

/* ------------------------------------------------------------------ */
/* Storage: one document per person in this browser                     */
/* ------------------------------------------------------------------ */

// Signed-in learners get their own document, so two people sharing a computer never see each other's progress.
export const store = createProgressStore()
/** The document is read at the first use, not when this file is imported. */
let ready = false
const documentKey = (user: string | null) => `vitv-progress:${user ?? 'guest'}`
const legacyKey = (user: string | null) => (name: string) => user ? `vitv-user:${user}:${name}` : `vitv-${name}`

function parseDocument(raw: string | null): ProgressDocument | null {
  try {
    const parsed = raw ? JSON.parse(raw) as Partial<ProgressDocument> : null
    return parsed && typeof parsed === 'object' ? { ...emptyProgress(), ...parsed } : null
  } catch { return null }
}

/** Before, the pledge had its own place in the browser. */
const oldPledge = (user: string | null) => Date.parse(window.localStorage.getItem(`vitv-pledge:${user ?? 'guest'}`) ?? '') || 0

function readDocument(user: string | null): ProgressDocument {
  try {
    const stored = parseDocument(window.localStorage.getItem(documentKey(user)))
    if (stored) return stored.pledgedAt ? stored : { ...stored, pledgedAt: oldPledge(user) }
    const key = legacyKey(user)
    const names = [...labs.map(lab => `lab:${lab.slug}`), 'activity']
    if (!names.some(name => window.localStorage.getItem(key(name)) !== null)) return { ...emptyProgress(), pledgedAt: oldPledge(user) }
    const migrated = readLegacyProgress(name => window.localStorage.getItem(key(name)), labs.map(lab => lab.slug), Date.now())
    window.localStorage.setItem(documentKey(user), JSON.stringify(migrated))
    names.forEach(name => window.localStorage.removeItem(key(name)))
    return migrated
  } catch { return emptyProgress() }
}

const owner = () => store.getState().progress.owner
function load(user: string | null) {
  ready = true
  store.dispatch(progressActions.loaded({ owner: user, document: readDocument(user) }))
}
export function currentProgress(): ProgressDocument {
  if (!ready) load(owner())
  return store.getState().progress.document
}
/** False when the last change came from the server or another tab. */
export const changedHere = () => store.getState().progress.local

/** Sends a change to Redux and keeps a copy in the browser. */
function commit(action: Parameters<typeof store.dispatch>[0]) {
  currentProgress()
  store.dispatch(action)
  try { window.localStorage.setItem(documentKey(owner()), JSON.stringify(store.getState().progress.document)) } catch { /* Storage full or blocked: progress lasts until reload. */ }
}

export function subscribeProgress(listener: () => void) {
  let seen = store.getState().progress
  return store.subscribe(() => {
    if (store.getState().progress === seen) return
    seen = store.getState().progress
    listener()
  })
}

// Another tab changed the progress.
window.addEventListener('storage', event => {
  if (event.key !== null && event.key !== documentKey(owner())) return
  load(owner())
})

export function setProgressOwner(user: string | null) {
  if (owner() === user) return
  load(user)
}

/** Move what a guest finished into the account they just created. */
export function claimGuestProgress(user: string) {
  const guest = readDocument(null)
  try {
    window.localStorage.setItem(documentKey(user), JSON.stringify(mergeProgress(readDocument(user), guest)))
    window.localStorage.removeItem(documentKey(null))
  } catch { /* Storage unavailable: nothing to move. */ }
}

export function forgetProgress(user: string) {
  try { window.localStorage.removeItem(documentKey(user)) } catch { /* ignore */ }
}

/** Combine with what the server has. Keeps anything done here while the request was running. */
export function applyRemoteProgress(user: string, remote: ProgressDocument) {
  if (owner() !== user) return
  const merged = mergeProgress(currentProgress(), remote)
  if (JSON.stringify(merged) !== JSON.stringify(currentProgress())) commit(progressActions.synced(merged))
}

/* ------------------------------------------------------------------ */
/* Reading and changing progress                                        */
/* ------------------------------------------------------------------ */

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** When a change happens. */
const stamp = () => ({ at: Date.now(), day: dayKey(new Date()) })

function daysAgo(count: number) {
  const date = new Date()
  date.setDate(date.getDate() - count)
  return date
}

export const loadLabProgress = (slug: string): LabEntry | null => currentProgress().labs[slug] ?? null

export function saveLabProgress(slug: string, entry: Omit<LabEntry, 'updatedAt'>) {
  const document = currentProgress()
  const old = document.labs[slug]
  if (old && old.answered === entry.answered && old.earned === entry.earned && old.completed.join() === entry.completed.join()) return
  commit(progressActions.labSaved({ slug, entry, ...stamp() }))
}

export const labTasksDone = (slug: string) => currentProgress().labs[slug]?.completed.length ?? 0
export const labProgressPercent = (lab: Lab) => Math.round((labTasksDone(lab.slug) / LAB_TASK_COUNT) * 100)

export const lessonProgress = (id: string): LessonEntry | null => currentProgress().lessons[id] ?? null

export function saveLessonProgress(id: string, step: number, done: boolean) {
  const old = currentProgress().lessons[id]
  const entry = { step: Math.max(step, old?.step ?? 0), done: done || (old?.done ?? false) }
  if (old && old.step === entry.step && old.done === entry.done) return
  commit(progressActions.lessonSaved({ id, entry, ...stamp() }))
}

export const guideNotes = (slug: string): GuideEntry | null => currentProgress().guides[slug] ?? null

export function saveGuideNotes(slug: string, entry: Omit<GuideEntry, 'updatedAt'>) {
  commit(progressActions.guideSaved({ slug, entry, at: Date.now() }))
}

export function savePledge() {
  if (!currentProgress().pledgedAt) commit(progressActions.pledged(Date.now()))
}

export const caseProgress = (id: string): CaseEntry | null => currentProgress().cases[id] ?? null

export function saveCaseProgress(id: string, solved: string[], done: boolean) {
  const old = currentProgress().cases[id]
  const all = [...new Set([...(old?.solved ?? []), ...solved])]
  if (all.length === (old?.solved.length ?? 0) && done === (old?.done ?? false)) return
  commit(progressActions.caseSaved({ id, entry: { solved: all, done: done || (old?.done ?? false) }, ...stamp() }))
}

/* ------------------------------------------------------------------ */
/* Live statistics                                                      */
/* ------------------------------------------------------------------ */

export interface DayActivity { label: string; tasks: number }
export interface CategoryStats { category: LabCategory; labs: number; completed: number; tasksDone: number; tasksTotal: number; xp: number }
export interface ProgressStats {
  xp: number
  possibleXp: number
  completedLabs: Lab[]
  startedLabs: Lab[]
  lessonsDone: string[]
  casesDone: string[]
  tasksDone: number
  tasksTotal: number
  categories: CategoryStats[]
  week: DayActivity[]
  streak: number
}

/** The last seven days, oldest first. */
function weekActivity(activity: Record<string, number>): DayActivity[] {
  return [6, 5, 4, 3, 2, 1, 0].map(count => {
    const date = daysAgo(count)
    return { label: date.toLocaleDateString('en', { weekday: 'short' }), tasks: activity[dayKey(date)] ?? 0 }
  })
}

/** Consecutive active days. Today only counts once something is done, but does not break the streak before that. */
function currentStreak(activity: Record<string, number>) {
  let streak = 0
  let offset = activity[dayKey(new Date())] ? 0 : 1
  while (activity[dayKey(daysAgo(offset))]) { streak += 1; offset += 1 }
  return streak
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

export function computeStats(document: ProgressDocument = currentProgress()): ProgressStats {
  const rows = labs.map(lab => ({ lab, done: document.labs[lab.slug]?.completed.length ?? 0, complete: document.labs[lab.slug]?.earned ?? false }))
  const lessonXp = xp.lessons as Record<string, number>
  const caseXp = xp.cases as Record<string, number>
  const lessonsDone = Object.keys(lessonXp).filter(id => document.lessons[id]?.done)
  const casesDone = Object.keys(caseXp).filter(id => document.cases[id]?.done)
  const categories = labCategories.filter((item): item is LabCategory => item !== 'All').map(category => {
    const inCategory = rows.filter(row => row.lab.category === category)
    const complete = inCategory.filter(row => row.complete)
    return {
      category,
      labs: inCategory.length,
      completed: complete.length,
      tasksDone: sum(inCategory.map(row => row.done)),
      tasksTotal: inCategory.length * LAB_TASK_COUNT,
      xp: sum(complete.map(row => row.lab.xp)),
    }
  })
  return {
    xp: sum(rows.filter(row => row.complete).map(row => row.lab.xp)) + sum(lessonsDone.map(id => lessonXp[id])) + sum(casesDone.map(id => caseXp[id])),
    possibleXp: sum(labs.map(lab => lab.xp)) + sum(Object.values(lessonXp)) + sum(Object.values(caseXp)),
    completedLabs: rows.filter(row => row.complete).map(row => row.lab),
    startedLabs: rows.filter(row => row.done > 0 && row.done < LAB_TASK_COUNT).map(row => row.lab),
    lessonsDone,
    casesDone,
    tasksDone: sum(rows.map(row => row.done)),
    tasksTotal: labs.length * LAB_TASK_COUNT,
    categories,
    week: weekActivity(document.activity),
    streak: currentStreak(document.activity),
  }
}

/** Re-renders whenever progress changes, in this tab or another. */
export function useProgressStats(): ProgressStats {
  currentProgress() // read the document before the first selection
  return computeStats(useSelector((state: RootState) => state.progress.document))
}
