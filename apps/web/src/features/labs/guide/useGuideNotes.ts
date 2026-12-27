import { useCallback, useSyncExternalStore } from 'react'
import { guideNotes, saveGuideNotes, subscribeProgress } from '@/features/progress/progressStore'

/** What a learner wrote in a guide, and how far each task is open. Saved with the rest of the progress. */
export interface GuideNotes { tried: string[]; nudge: boolean[]; answer: boolean[] }

const empty: GuideNotes = { tried: ['', '', ''], nudge: [false, false, false], answer: [false, false, false] }

export function useGuideNotes(slug: string) {
  const notes: GuideNotes = useSyncExternalStore(subscribeProgress, () => guideNotes(slug)) ?? empty
  const change = useCallback(<K extends keyof GuideNotes>(part: K, index: number, value: GuideNotes[K][number]) => {
    const { tried, nudge, answer } = guideNotes(slug) ?? empty
    const old: GuideNotes = { tried, nudge, answer }
    saveGuideNotes(slug, { ...old, [part]: (old[part] as unknown[]).map((item, i) => i === index ? value : item) })
  }, [slug])
  return { notes, change }
}
