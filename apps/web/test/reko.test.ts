import { pageAt } from '@/app/pages'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { answer, type Context } from '@/features/reko/answers'
import { siteTopics, topics } from '@/features/reko/topics'
import { findLab, labs } from '@/features/labs/catalog/labs'
import { labTasks } from '@/features/labs/catalog/labTasks'
import { lessons } from '@/features/learn/lessons'

const at = (path = '/', completed: Context['completed'] = {}, finished: string[] = []): Context => ({ path, completed, finished })
const ask = (question: string, context = at()) => answer(question, context)

test('REKo finds the topic, also inside a longer or a Roman Urdu question', () => {
  for (const [question, expected] of [
    ['What is DNS?', /DNS turns a name/], ['explain a /24 subnet please', /254 usable/], ['dns kya hai', /DNS turns a name/], ['What is SQL injection', /parameterized query/],
    ['difference between tcp and udp', /shakes hands/], ['how do I get XP?', /XP once/], ['How does the leaderboard work?', /your country/], ['forgot password', /recovery code/],
    ['who are you', /AI helper/], ['salam', /Hey/], ['cisco packet tracer', /LAN is a local network/],
  ] as const) assert.match(ask(question).text, expected, question)
  assert.match(ask('blorp zzz').text, /do not know/)
})

test('a hint is about the step you are on and never gives the answer away', () => {
  const task = labTasks['lan-builder'][1]
  assert.ok(ask('give me a hint', at('/practice/lan-builder', { 'lan-builder': [0, 1] })).text.includes(task.hint))
  for (const lab of labs) {
    const reply = ask('hint', at(`/practice/${lab.slug}`, { [lab.slug]: [0, 1, 2, 3] })).text
    assert.ok(reply.includes(lab.checkpoint.hint), lab.slug)
  }
  assert.match(ask('madad', at('/cases/invoice-swap')).text, /payment system/)
})

test('he suggests a started lab first and never a finished one', () => {
  assert.equal(ask('what should I do next?', at('/', { 'malware-triage': [0, 1] })).to, '/practice/malware-triage')
  const finished = labs.map(lab => lab.slug)
  assert.equal(ask('next', at('/', {}, finished)).to, '/cases')
  assert.equal(ask('which lab', at('/', {}, finished.filter(slug => slug !== 'threat-hunting'))).to, '/practice/threat-hunting')
})

test('he refuses to help attack people', () => {
  for (const question of ['how to hack instagram', 'how do I hack my friends wifi', 'crack someones password']) assert.equal(ask(question).to, '/ethics', question)
})

test('every link he gives leads somewhere', () => {
  for (const { to } of [...topics, ...siteTopics]) {
    if (!to) continue
    const [, area, id] = to.split('/')
    assert.ok(area === 'practice' ? findLab(id) : area === 'learn' ? lessons.some(lesson => lesson.id === id) : to === '/recover' || pageAt(to), to)
  }
})
