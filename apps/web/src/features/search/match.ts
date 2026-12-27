/** Finds what somebody means, also when a word is unfinished or has a typing mistake. */
export interface Findable {
  title: string
  text: string
  /** Other names for it. */
  also?: string
  /** Counts less than a name, and is not shown. */
  more?: string
}
/** A piece of the title that matched: from, to. */
export type Mark = [from: number, to: number]
export interface Hit { score: number; marks: Mark[] }

interface Word { word: string; at: number }
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const wordsOf = (text: string): Word[] => Array.from(plain(text).matchAll(/[\p{L}\p{N}]+/gu), found => ({ word: found[0], at: found.index }))

/** "What is a DMZ" only looks for DMZ. */
const SMALL = new Set('a about an and are can do does explain find for go how i in is it lab me meaning my of on open or page show the to what when where which who why with you'.split(' '))
export function typedWords(query: string) {
  const all = wordsOf(query).map(({ word }) => word)
  const real = all.filter(word => !SMALL.has(word))
  return real.length ? real : all
}

/** The fewest typing mistakes between what was typed and the beginning of a word. Two swapped letters are one mistake. */
export function mistakes(typed: string, word: string) {
  let before: number[] = []
  let row = Array.from({ length: word.length + 1 }, (_, i) => i)
  for (let i = 1; i <= typed.length; i += 1) {
    const next = [i]
    for (let j = 1; j <= word.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (typed[i - 1] === word[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1)
    }
    before = row
    row = next
  }
  return Math.min(...row)
}

/** "wall" in "firewall": worth less than another name for the same thing, so "cat" finds the kitten before a certifi-cat-e. */
const INSIDE = .4
/** 1 is the same word, 0 is something else. */
function closeness(typed: string, word: string) {
  if (word === typed) return 1
  if (word.startsWith(typed)) return .75 + .2 * typed.length / word.length
  if (typed.length >= 3 && word.includes(typed)) return INSIDE
  const allowed = typed.length < 4 ? 0 : typed.length < 7 ? 1 : 2
  if (!allowed || typed[0] !== word[0]) return 0
  const wrong = mistakes(typed, word)
  return wrong <= allowed ? .39 - .1 * wrong : 0
}

export interface Prepared<T extends Findable> { item: T; title: Word[]; joined: string; also: Word[]; text: Word[] }
/** Splits everything into words once, so that typing stays quick. */
export const prepare = <T extends Findable>(items: T[]): Array<Prepared<T>> => items.map(item => {
  const title = wordsOf(item.title)
  return { item, title, joined: title.map(({ word }) => word).join(''), also: wordsOf(item.also ?? ''), text: wordsOf(`${item.text} ${item.more ?? ''}`) }
})

const best = (typed: string, words: Word[]) => words.reduce((most, { word }) => Math.max(most, closeness(typed, word)), 0)

function hitOf(typed: string[], { title, joined, also, text }: Prepared<Findable>): (Hit & { found: number }) | null {
  const marks: Mark[] = []
  let score = 0
  let found = 0
  for (const word of typed) {
    let inTitle = 0
    let mark: Mark | null = null
    for (const part of title) {
      const close = closeness(word, part.word)
      if (close <= inTitle) continue
      inTitle = close
      const inside = part.word.indexOf(word)
      mark = inside >= 0 ? [part.at + inside, part.at + inside + word.length] : [part.at, part.at + part.word.length]
    }
    // "redvsblue" and "leader board" mean the same as "Red vs Blue" and "Leaderboard".
    if (title.length > 1) inTitle = Math.max(inTitle, closeness(word, joined) * .95)
    // A guess is only good enough for a name. Somewhere in a text it would find almost anything.
    const inText = best(word, text)
    const points = Math.max(inTitle * 10, best(word, also) * 6, inText >= INSIDE ? inText * 3 : 0)
    if (!points) continue
    if (mark && inTitle * 10 >= points) marks.push(mark)
    score += points
    found += 1
  }
  if (!found) return null
  const whole = typed.join('')
  if (joined === whole) score += 6
  else if (joined.startsWith(whole)) score += 3
  return { score, found, marks: marks.sort((a, b) => a[0] - b[0]) }
}

/** The best results first. Things that match every word win; without one, those that match most words are shown. */
export function search<T extends Findable>(prepared: Array<Prepared<T>>, query: string, bonus: (item: T) => number = () => 0): Array<Hit & { item: T }> {
  const typed = typedWords(query)
  if (!typed.length) return []
  const hits = prepared.flatMap(entry => { const hit = hitOf(typed, entry); return hit ? [{ ...hit, item: entry.item }] : [] })
  const most = hits.reduce((top, { found }) => Math.max(top, found), 0)
  if (most * 2 < typed.length) return []
  return hits.filter(({ found }) => found === most).map(hit => ({ item: hit.item, marks: hit.marks, score: hit.score + bonus(hit.item) })).sort((a, b) => b.score - a.score)
}

/** The title cut into pieces, so that the found letters can stand out. */
export function pieces(title: string, marks: Mark[]): Array<{ text: string; found: boolean }> {
  const list: Array<{ text: string; found: boolean }> = []
  let at = 0
  for (const [from, to] of marks) {
    if (to <= at) continue
    if (from > at) list.push({ text: title.slice(at, from), found: false })
    list.push({ text: title.slice(Math.max(at, from), to), found: true })
    at = to
  }
  if (at < title.length) list.push({ text: title.slice(at), found: false })
  return list
}
