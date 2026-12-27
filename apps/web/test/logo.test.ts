import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { logoInside, splashInside } from '@/shared/logo/logo'
import { themes } from '@/shared/theme/theme'

const file = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
const letters = (svg: string) => [...svg.matchAll(/ d="(M(?:13 18|33 25\.6)[^"]+)"/g)].map(match => match[1])

test('the browser icon shows the same letters as the logo', () => {
  assert.equal(letters(logoInside('a')).length, 2)
  assert.deepEqual(letters(file('public/favicon.svg')), letters(logoInside('a')))
})

test('two logos on one page do not share gradients', () => {
  const ids = (svg: string) => [...svg.matchAll(/ id="([^"]+)"/g)].map(match => match[1])
  assert.equal(new Set([...ids(logoInside('a')), ...ids(logoInside('b'))]).size, ids(logoInside('a')).length * 2)
})

test('the splash is part of the first page and does not need the app', () => {
  const page = file('index.html')
  assert.ok(page.indexOf('/boot.js') < page.indexOf('<!-- splash style -->'))
  assert.ok(page.includes('<!-- splash -->'))
  assert.equal(splashInside(), splashInside())
  assert.doesNotMatch(splashInside(), /NaN|undefined|<script/)
  assert.ok(file('public/boot.js').includes("'vitv-theme'") && themes.length > 0)
})
