import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { labTasks } from '@/features/labs/catalog/labTasks'
import { labs } from '@/features/labs/catalog/labs'
import { guides } from '@/features/labs/guide/guides'
import { playGuide } from '@/features/labs/guide/play'
import { hasTried } from '@/features/labs/guide/tried'

test('every lab has a guide, and nothing else has one', () => {
  assert.deepEqual(Object.keys(guides).sort(), labs.map(lab => lab.slug).sort())
})

for (const lab of labs) {
  test(`the guide of ${lab.slug} really solves the lab`, () => {
    const solved = playGuide(lab.slug)
    assert.equal(solved.length, 3)
    guides[lab.slug].tasks.forEach((task, index) => {
      const name = `${lab.slug} task ${index + 1}`
      for (const text of [task.think, task.nudge, task.look]) assert.ok(text.length > 20, name)
      assert.ok(task.run?.length || task.steps?.length, `${name} has no answer`)
      if (task.run) assert.ok(solved[index].events.includes(labTasks[lab.slug][index].event), `${name}: the commands do not finish the task\n${JSON.stringify(solved[index].picture, null, 1)}`)
    })
    assert.equal(guides[lab.slug].flow.length, 4)
    assert.equal(guides[lab.slug].words.length, 3)
  })
}

test('every lab has a PDF guide with notes, ticks and covered answers', () => {
  const folder = join(import.meta.dirname, '../public/guides')
  assert.deepEqual(readdirSync(folder).sort(), labs.map(lab => `${lab.slug}.pdf`).sort(), 'run: npm run guides')
  for (const lab of labs) {
    const file = readFileSync(join(folder, `${lab.slug}.pdf`))
    const text = file.toString('latin1')
    assert.ok(file.length < 600_000, `${lab.slug}.pdf is too big`)
    for (const name of ['note1', 'tried1', 'cover1', 'note3', 'tried3', 'cover3', 'final', 'goal3']) assert.ok(text.includes(`/T (${name})`), `${lab.slug}.pdf has no field ${name}`)
    // The update at the end of the file has to point at the right places, or the PDF does not open.
    const table = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(text)![1])
    assert.equal(text.slice(table, table + 4), 'xref')
    for (const [, id, place] of text.slice(table).matchAll(/\n(\d+) 1\n(\d{10}) 00000 n /g)) assert.ok(text.startsWith(`${id} 0 obj`, Number(place)), `${lab.slug}.pdf object ${id}`)
  }
})

test('a guide opens after one honest sentence', () => {
  for (const note of ['', '   ', 'x', 'aaaaaaaaaaaaaaaaaaaa', '. . . . . . . . . . . . .', 'abab abab abab abab']) assert.ok(!hasTried(note), note)
  for (const note of ['I ran ls and saw two folders', 'maine cd likha magar error aya', 'میں نے پہلے فولڈر کھولا']) assert.ok(hasTried(note), note)
})
