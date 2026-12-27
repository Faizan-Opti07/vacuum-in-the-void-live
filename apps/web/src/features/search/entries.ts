import type { Page } from '@/app/pages'
import { cases } from '@/features/cases/cases'
import { labs } from '@/features/labs/catalog/labs'
import { labTasks } from '@/features/labs/catalog/labTasks'
import { guides } from '@/features/labs/guide/guides'
import { lessons } from '@/features/learn/lessons'
import type { Pet } from '@/shared/pet/petChoice'
import { themes, type Theme } from '@/shared/theme/theme'
import { prepare, search, type Findable, type Prepared } from './match'

/*
 * Everything the quick search can find. It loads when the search opens for the first time.
 * Final answers, hints and case solutions are left out on purpose: a search must not solve a lab.
 */
export type Kind = 'Page' | 'Lab' | 'Lesson' | 'Case' | 'Guide' | 'Word' | 'Theme' | 'Pet'
export interface Entry extends Findable {
  id: string
  kind: Kind
  note: string
  to?: string
  page?: Page
  theme?: Theme
  pet?: Pet
}

/** The names of the tools a lab uses, without what to type after them. */
const toolsOf = (slug: string) => [...new Set((guides[slug]?.tasks ?? []).flatMap(task => (task.run ?? []).map(line => line.split(' ')[0])))].join(' ')
const LIGHT = ['light', 'white']

type Pets = ReadonlyArray<{ id: Pet; name: string; kind: string }>
/** `pets` is empty where no pet can follow a mouse. */
export function entriesOf(pages: Page[], pets: Pets): Entry[] {
  const words = new Map<string, Entry>()
  for (const lab of labs) for (const [word, meaning] of guides[lab.slug]?.words ?? []) {
    if (!words.has(word)) words.set(word, { id: `word:${word}`, kind: 'Word', title: word, text: meaning, note: 'Word', to: `/practice/${lab.slug}/guide` })
  }
  return [
    ...pages.map((page): Entry => ({ id: page.to, kind: 'Page', title: page.name, text: page.text, also: page.also, note: 'Page', to: page.to, page })),
    ...labs.map((lab): Entry => ({
      id: `lab:${lab.slug}`, kind: 'Lab', title: lab.title, text: lab.subtitle, also: `${lab.category} ${lab.difficulty} ${toolsOf(lab.slug)}`,
      more: [...lab.objectives, ...labTasks[lab.slug].map(task => task.title)].join(' '), note: `Lab · ${lab.difficulty}`, to: `/practice/${lab.slug}`,
    })),
    ...lessons.map((lesson): Entry => ({ id: `lesson:${lesson.id}`, kind: 'Lesson', title: lesson.title, text: lesson.topics, also: 'lesson', more: lesson.steps.map(step => step.title).join(' '), note: `Lesson · ${lesson.minutes} min`, to: `/learn/${lesson.id}` })),
    ...cases.map((item): Entry => ({ id: `case:${item.id}`, kind: 'Case', title: item.title, text: item.summary, also: 'case', more: item.skills, note: `Case · ${item.difficulty}`, to: `/cases/${item.id}` })),
    ...words.values(),
    ...labs.filter(lab => guides[lab.slug]).map((lab): Entry => ({ id: `guide:${lab.slug}`, kind: 'Guide', title: `${lab.title} guide`, text: guides[lab.slug].idea, also: 'pdf', note: 'Guide', to: `/practice/${lab.slug}/guide` })),
    ...themes.map((theme): Entry => ({ id: `theme:${theme.id}`, kind: 'Theme', title: theme.name, text: LIGHT.includes(theme.id) ? 'Bright colours for the whole site' : 'Dark colours for the whole site', also: `theme colour color background ${LIGHT.includes(theme.id) ? 'day' : 'night'}`, note: 'Theme', theme })),
    ...pets.length ? [
      ...pets.map((pet): Entry => ({ id: `pet:${pet.id}`, kind: 'Pet', title: pet.name, text: `The ${pet.kind} that follows your mouse`, also: `pet ${pet.kind}${pet.id === 'kitten' ? ' cat' : ''}`, note: 'Pet', pet: pet.id })),
      { id: 'pet:off', kind: 'Pet', title: 'No pet', text: 'Nobody follows your mouse', also: 'pet off none hide remove', note: 'Pet', pet: 'off' } satisfies Entry,
    ] : [],
  ]
}

/** What people mostly want comes first when two things match equally well. */
const BONUS: Record<Kind, number> = { Page: 1.6, Lab: 1.2, Lesson: .8, Case: .8, Word: -7, Guide: -1.5, Theme: -3, Pet: 0 }
/** "What is a DMZ" wants the meaning first and not the lab. */
const QUESTION = /^\s*(what|explain|define|meaning)\b/i
const MOST: Partial<Record<Kind, number>> = { Word: 3, Guide: 3 }

export interface Found { entry: Entry; marks: Array<[number, number]> }
export interface Library { entries: Entry[]; prepared: Array<Prepared<Entry>> }
export const libraryOf = (pages: Page[], pets: Pets): Library => { const entries = entriesOf(pages, pets); return { entries, prepared: prepare(entries) } }

export function find(library: Library, query: string): Found[] {
  const shown: Partial<Record<Kind, number>> = {}
  const asks = QUESTION.test(query)
  return search(library.prepared, query, entry => entry.kind === 'Word' && asks ? 3 : BONUS[entry.kind])
    .filter(({ item: { kind } }) => (shown[kind] = (shown[kind] ?? 0) + 1) <= (MOST[kind] ?? 20))
    .slice(0, 20)
    .map(({ item, marks }) => ({ entry: item, marks }))
}
