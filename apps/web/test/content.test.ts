import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import xp from '@vacuum/shared/xp.json' with { type: 'json' }
import { cases, isCaseAnswer } from '@/features/cases/cases'
import { careerPaths } from '@/features/learn/data'
import { lessons } from '@/features/learn/lessons'
import { labTasks } from '@/features/labs/catalog/labTasks'
import { hasLabArt } from '@/features/labs/LabArt'
import { photoOf, photos } from '@/features/labs/photos'
import { easiestFirst, labGroups } from '@/features/labs/labOrder'
import { findLab, isCheckpointAnswer, labCategories, labs } from '@/features/labs/catalog/labs'
import { emptyProgress, mergeProgress, readLegacyProgress } from '@/features/progress/progressDocument'
import { themes } from '@/shared/theme/theme'
import { bitDifference, sha256 } from '@/shared/sha256'

test('every lab has three tasks, an accepted answer and the XP the server gives', () => {
  assert.deepEqual(labs.map(lab => lab.slug).sort(), Object.keys(xp.labs).sort())
  for (const lab of labs) {
    assert.equal(labTasks[lab.slug]?.length, 3, lab.slug)
    assert.equal(lab.objectives.length, 3, lab.slug)
    assert.equal(lab.xp, xp.labs[lab.slug as keyof typeof xp.labs], lab.slug)
    assert.ok(isCheckpointAnswer(lab.checkpoint, ` ${lab.checkpoint.answer.toUpperCase()} `), lab.slug)
    assert.ok(!isCheckpointAnswer(lab.checkpoint, 'wrong'), lab.slug)
    assert.ok(labCategories.includes(lab.category), lab.slug)
    assert.ok(hasLabArt(lab.slug), `${lab.slug} has no picture in LabArt.tsx`)
  }
})

test('the labs page shows every lab once, the easiest of a group first', () => {
  const shown = labGroups.flatMap(group => easiestFirst(labs.filter(lab => group.tracks.includes(lab.category))))
  assert.deepEqual(shown.map(lab => lab.slug).sort(), labs.map(lab => lab.slug).sort())
  assert.deepEqual(easiestFirst(labs.filter(lab => lab.category === 'Linux')).map(lab => lab.difficulty), ['Beginner', 'Medium', 'Hard'])
})

test('every lab has a small free photo that is in the project', () => {
  for (const lab of labs) assert.ok(Object.values(photos).includes(photoOf(lab)), lab.slug)
  for (const photo of Object.values(photos)) {
    assert.ok(statSync(join(import.meta.dirname, `../public/photos/${photo.file}.webp`)).size < 120_000, photo.file)
    assert.match(photo.source, /^https:\/\//)
  }
})

test('every track belongs to exactly one career path', () => {
  assert.deepEqual(careerPaths.flatMap(path => path.tracks).sort(), labCategories.filter(item => item !== 'All').sort())
})

test('every lesson can be drawn, answered and practised', () => {
  assert.deepEqual(lessons.map(lesson => lesson.id).sort(), Object.keys(xp.lessons).sort())
  for (const lesson of lessons) {
    assert.ok(findLab(lesson.lab), lesson.id)
    for (const step of lesson.steps) assert.ok(lesson.nodes[step.from] && lesson.nodes[step.to], step.title)
    for (const item of lesson.quiz) assert.ok(item.options[item.answer], item.question)
  }
})

test('every case answer is accepted and can be found in the evidence', () => {
  assert.deepEqual(cases.map(item => item.id).sort(), Object.keys(xp.cases).sort())
  for (const item of cases) {
    const evidence = JSON.stringify([item.alerts, item.events]).toLowerCase()
    for (const question of item.questions) {
      assert.ok(isCaseAnswer(question, ` ${question.answer.toUpperCase()} `), question.label)
      assert.ok(!isCaseAnswer(question, ''), question.label)
      // The CVE is knowledge the learner brings; its hint names the software and year.
      if (question.id !== 'vector') assert.ok(evidence.includes(question.answer.toLowerCase()), question.label)
    }
  }
})

test('labs never name a real public address or domain as a target', () => {
  const reserved = [/^10\./, /^127\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.0\.2\./, /^198\.51\.100\./, /^203\.0\.113\./, /^169\.254\./, /^0\.0\.0\.0$/, /^255\./, /^224\./]
  const folder = join(import.meta.dirname, '../src/features')
  const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter(name => /\.tsx?$/.test(name))
  for (const name of files) {
    for (const [address] of readFileSync(join(folder, name), 'utf8').matchAll(/(?<![\d.])\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(?![\d.])/g)) {
      assert.ok(reserved.some(range => range.test(address)), `${address} in ${name}`)
    }
  }
})

test('every theme in the menu has its colours in themes.css', () => {
  const css = readFileSync(join(import.meta.dirname, '../src/styles/tokens.css'), 'utf8') + readFileSync(join(import.meta.dirname, '../src/styles/themes.css'), 'utf8')
  const inCss = new Set([...css.matchAll(/\[data-theme='([\w-]+)'\]/g)].map(match => match[1]))
  assert.deepEqual([...inCss].sort(), themes.filter(theme => theme.id !== 'void').map(theme => theme.id).sort())
  assert.equal(themes[0].name, 'Clearing in the Sky')
  for (const theme of themes) {
    assert.ok(css.includes(`--accent: ${theme.accent};`), `${theme.id} accent differs from themes.css`)
    assert.ok(css.includes(`--accent-2: ${theme.accent2};`), `${theme.id} second accent differs from themes.css`)
    // A theme sets the scene's colours in its own rule or in the rule shared by its scene.
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , body]) => body.includes('--scene-4'))
    assert.ok(rules.some(([, selector]) => selector.includes(`data-theme='${theme.id}'`) || selector.includes(`data-scene='${theme.scene}'`)), `${theme.id} has no scene colours`)
  }
})

test('sha256 matches the standard, also across block borders', () => {
  for (const text of ['', 'abc', 'é🔒', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'a'.repeat(1000)]) assert.equal(sha256(text), createHash('sha256').update(text).digest('hex'))
  assert.equal(bitDifference('00ff', '0000'), 8)
})

test('merging keeps the newest version of each item', () => {
  const lab = (completed: number[], updatedAt: number) => ({ completed, answered: false, earned: false, updatedAt })
  const phone = { ...emptyProgress(), labs: { a: lab([0, 1, 2], 20), b: lab([0], 5) }, activity: { '2026-12-01': 3 } }
  const laptop = { ...emptyProgress(), labs: { a: lab([0], 10), b: lab([], 9) }, activity: { '2026-12-01': 1, '2026-12-02': 2 } }
  const merged = mergeProgress(phone, laptop)
  assert.deepEqual(merged, mergeProgress(laptop, phone))
  assert.deepEqual(merged.labs.a.completed, [0, 1, 2])
  assert.deepEqual(merged.labs.b.completed, [], 'a later reset wins')
  assert.deepEqual(merged.activity, { '2026-12-01': 3, '2026-12-02': 2 })
  const note = (text: string, updatedAt: number) => ({ tried: [text, '', ''], nudge: [true, false, false], answer: [false, false, false], updatedAt })
  const guides = mergeProgress({ ...emptyProgress(), guides: { a: note('new', 9) }, pledgedAt: 70 }, { ...emptyProgress(), guides: { a: note('old', 2), b: note('other', 1) }, pledgedAt: 50 })
  assert.deepEqual([guides.guides.a!.tried[0], guides.guides.b!.tried[0], guides.pledgedAt], ['new', 'other', 50])
  const { guides: _g, pledgedAt: _p, ...older } = emptyProgress() // A server that does not know them must not remove them
  const kept = mergeProgress({ ...emptyProgress(), guides: { a: note('mine', 1) }, pledgedAt: 5 }, older as ReturnType<typeof emptyProgress>)
  assert.deepEqual([kept.guides.a!.tried[0], kept.pledgedAt], ['mine', 5])
})

test('progress saved by older versions of the site is kept', () => {
  const old: Record<string, string> = { 'lab:linux-fundamentals': '{"completed":[0,1,2,3,4],"answered":true}', 'lab:build-a-dmz': 'broken', activity: '{"2026-12-01":4,"nonsense":1}' }
  const migrated = readLegacyProgress(name => old[name] ?? null, ['linux-fundamentals', 'build-a-dmz'], 1)
  assert.equal(migrated.labs['linux-fundamentals'].earned, true)
  assert.equal(migrated.labs['build-a-dmz'], undefined)
  assert.deepEqual(migrated.activity, { '2026-12-01': 4 })
})
