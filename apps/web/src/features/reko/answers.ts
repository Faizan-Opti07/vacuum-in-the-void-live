import { cases } from '@/features/cases/cases'
import { labTasks } from '@/features/labs/catalog/labTasks'
import { findLab, labs } from '@/features/labs/catalog/labs'
import { lessons } from '@/features/learn/lessons'
import { siteTopics, topics, type Topic } from './topics'

/*
 * How REKo finds an answer. He first matches words against the site's own lessons, hints and
 * help texts. Only a question with no match here is sent to the server, which asks an AI model.
 */
export interface Context {
  path: string
  /** Finished step numbers of each lab: 0 is the introduction, 1 to 3 the tasks, 4 the question. */
  completed: Record<string, number[]>
  /** Labs that were finished at least once. */
  finished: string[]
}
export interface Answer { text: string; to?: string; label?: string; /** No local answer: the AI may be asked. */ unknown?: boolean }

const clean = (text: string) => ` ${text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `
const has = (text: string, ...words: string[]) => words.some(word => text.includes(clean(word)))

function match(text: string, list: Topic[]) {
  let best: { topic: Topic; length: number } | null = null
  for (const topic of list) for (const word of topic.words) if (has(text, word) && word.length > (best?.length ?? 0)) best = { topic, length: word.length }
  return best && { text: best.topic.text, to: best.topic.to, label: best.topic.label, length: best.length }
}

/** The next open step of the page the learner is on. Never gives the final answer away. */
function hintHere({ path, completed }: Context): Answer | null {
  const [, area, id] = path.split('/')
  const lab = area === 'practice' ? findLab(id) : undefined
  if (lab) {
    const done = completed[lab.slug] ?? []
    const next = [1, 2, 3].find(step => !done.includes(step))
    if (next) { const task = labTasks[lab.slug][next - 1]; return { text: `Your next task is “${task.title}”. ${task.hint}` } }
    return done.includes(4) ? { text: `You finished ${lab.title}. Well done!`, ...suggest(lab.slug, completed, []) } : { text: `Only the question is left. ${lab.checkpoint.hint}` }
  }
  const investigation = area === 'cases' ? cases.find(item => item.id === id) : undefined
  return investigation ? { text: investigation.mentor } : null
}

const LEVELS = ['Beginner', 'Easy', 'Medium', 'Hard']
function suggest(skip: string, completed: Context['completed'], finished: string[]) {
  const open = labs.filter(lab => lab.slug !== skip && !finished.includes(lab.slug) && (completed[lab.slug]?.length ?? 0) < 5)
  // Something already started comes first, then the easiest.
  const next = [...open].sort((a, b) => Number((completed[b.slug]?.length ?? 0) > 1) - Number((completed[a.slug]?.length ?? 0) > 1) || LEVELS.indexOf(a.difficulty) - LEVELS.indexOf(b.difficulty) || a.duration - b.duration)[0]
  return next && { to: `/practice/${next.slug}`, label: next.title }
}

export function answer(question: string, context: Context): Answer {
  const text = clean(question)
  if (!text.trim()) return { text: 'Ask me something, or click one of the suggestions.' }

  // Help with attacks on people is never given, however the question is put.
  if (has(text, 'hack', 'crack', 'spy', 'steal') && has(text, 'instagram', 'facebook', 'whatsapp', 'snapchat', 'tiktok', 'gmail', 'wifi', 'wi fi', 'friend', 'friends', 'girlfriend', 'boyfriend', 'someone', 'someones', 'neighbour', 'neighbor', 'teacher', 'school', 'bank')) {
    return { text: 'I cannot help with that. Getting into someone else’s account or network is a crime, and it hurts people. If you are locked out of your own account, use the official recovery page. To learn how attacks work, use the labs.', to: '/ethics', label: 'Rules and ethics' }
  }

  const topic = match(text, topics)
  const site = match(text, siteTopics)
  if (topic && has(text, 'what', 'whats', 'explain', 'define', 'meaning', 'mean', 'means', 'difference', 'why', 'how', 'kya', 'matlab', 'kaise', 'samjhao')) return topic.length >= (site?.length ?? 0) ? topic : site!
  if (has(text, 'who are you', 'your name', 'reko', 'rekonansenceee', 'are you ai', 'are you a bot', 'raccoon', 'tum kon', 'kaun ho')) return { text: 'I am ReKonanSenceee, but call me REKo. I am a raccoon and I live here. I answer from the lessons and hints of this site. For other questions I ask an AI helper, so never type passwords or personal details.' }
  if (has(text, 'hint', 'stuck', 'help me', 'help', 'task', 'what do i do', 'what now', 'madad', 'kya karun', 'phans', 'ishara')) return hintHere(context) ?? { text: 'Open a lab or a case and ask me for a hint there. I will look at the step you are on.', ...suggest('', context.completed, context.finished) }
  if (has(text, 'next', 'start', 'begin', 'recommend', 'which lab', 'beginner', 'where', 'agla', 'agli', 'kahan', 'shuru', 'konsi', 'kaunsi')) {
    const next = suggest('', context.completed, context.finished)
    return next ? { text: 'This one fits you best right now:', ...next } : { text: 'You have finished every lab. Try the investigation cases next.', to: '/cases', label: 'Cases' }
  }
  if (site && site.length >= (topic?.length ?? 0)) return site
  if (topic) return topic

  // A lab, lesson or case with one of these words in its title
  const words = text.trim().split(' ').filter(word => word.length > 3 && !['your', 'this', 'that', 'with', 'about', 'first', 'basics', 'tell', 'show', 'open'].includes(word))
  const found = [
    ...labs.map(item => ({ title: item.title, to: `/practice/${item.slug}`, text: item.subtitle })),
    ...lessons.map(item => ({ title: item.title, to: `/learn/${item.id}`, text: `A short lesson about ${item.topics.replaceAll(' · ', ', ')}.` })),
    ...cases.map(item => ({ title: item.title, to: `/cases/${item.id}`, text: item.summary })),
  ].find(item => words.some(word => has(clean(item.title), word)))
  if (found) return { text: found.text, to: found.to, label: found.title }

  if (has(text, 'hi', 'hello', 'hey', 'salam', 'assalam', 'assalamualaikum', 'aoa')) return { text: 'Hey! Ask me what a word means, or ask for a hint while you are in a lab.' }
  if (has(text, 'thanks', 'thank you', 'thx', 'shukriya')) return { text: 'You are welcome. Back to the tracks!' }
  return { text: 'I do not know that one. I only know this site: security words, hints for the lab you are in, and which lab to do next.', unknown: true }
}

/** Buttons under the chat, chosen for the page. */
export function suggestions(path: string): string[] {
  if (/^\/(practice|cases)\/./.test(path)) return ['Give me a hint', 'What is a firewall?', 'What should I do next?']
  if (path === '/leaderboard') return ['How does the leaderboard work?', 'How do I get XP?', 'What should I do next?']
  return ['What should I do next?', 'What is DNS?', 'Explain a /24 subnet']
}
