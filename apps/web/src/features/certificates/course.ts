import xp from '@vacuum/shared/xp.json'
import type { ProgressStats } from '@/features/progress/progressStore'

const size = (group: keyof typeof xp) => Object.keys(xp[group]).length

/** How far a learner is with everything the course certificate needs. */
export function courseProgress(stats: Pick<ProgressStats, 'completedLabs' | 'lessonsDone' | 'casesDone'>) {
  const parts = [
    { name: 'Labs', done: stats.completedLabs.length, total: size('labs'), to: '/practice' },
    { name: 'Lessons', done: stats.lessonsDone.length, total: size('lessons'), to: '/learn' },
    { name: 'Investigations', done: stats.casesDone.length, total: size('cases'), to: '/cases' },
  ]
  const done = parts.reduce((sum, part) => sum + part.done, 0)
  const total = parts.reduce((sum, part) => sum + part.total, 0)
  return { parts, done, total, complete: done === total }
}
