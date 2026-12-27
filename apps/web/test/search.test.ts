import assert from 'node:assert/strict'
import test from 'node:test'
import { pages } from '@/app/pages'
import { cases } from '@/features/cases/cases'
import { labs } from '@/features/labs/catalog/labs'
import { entriesOf, find, libraryOf } from '@/features/search/entries'
import { mistakes, pieces, typedWords } from '@/features/search/match'

const pets = [{ id: 'dragon', name: 'Hun-Tiandi', kind: 'dragon' }, { id: 'kitten', name: 'Mano', kind: 'kitten' }] as const
const library = libraryOf(pages, pets)
const first = (query: string) => find(library, query)[0]?.entry.id
const ids = (query: string) => find(library, query).map(({ entry }) => entry.id)

test('the search finds what people mean', () => {
  const wanted: Record<string, string> = {
    firewall: 'lab:live-firewall', metasploit: 'lab:metasploitable-2', leader: '/leaderboard', 'leader board': '/leaderboard', redvsblue: '/battle', battle: '/battle',
    'load balancer': '/engine', redis: '/engine', sakura: 'theme:sakura', 'theme gold': 'theme:gold', kitten: 'pet:kitten', dragon: 'pet:dragon',
    certificate: '/certificates', 'my networks': '/networks', experts: '/experts', password: '/account', midnight: 'case:midnight-breach', phishing: 'lab:phishing-analysis', home: '/', labs: '/practice',
  }
  for (const [query, id] of Object.entries(wanted)) assert.equal(first(query), id, query)
  assert.ok(ids('nmap').includes('lab:network-enumeration'), 'a lab is found by its tool')
  assert.ok(ids('cat').includes('lab:linux-fundamentals') && ids('cat').includes('pet:kitten'), 'a command, and a pet')
  assert.deepEqual([first('dmz'), first('what is a dmz')], ['lab:build-a-dmz', 'word:DMZ'])
})

test('typing mistakes and unfinished words still work', () => {
  for (const [query, id] of Object.entries({ firewal: 'lab:live-firewall', fierwall: 'lab:live-firewall', metasplotable: 'lab:metasploitable-2', leaderbord: '/leaderboard', certificats: '/certificates', sakrua: 'theme:sakura', forensisc: 'lab:digital-forensics-fundamentals' })) {
    assert.ok(ids(query).slice(0, 3).includes(id), `${query} gave ${ids(query).slice(0, 3).join(', ')}`)
  }
  assert.deepEqual([mistakes('fierwall', 'firewall'), mistakes('fire', 'firewall'), mistakes('cat', 'dog')], [1, 0, 3])
})

test('nonsense finds nothing, and small words do not get in the way', () => {
  assert.deepEqual([ids('qwxzv'), ids('   '), ids('!!')], [[], [], []])
  assert.deepEqual([typedWords('What is a DMZ?'), typedWords('how to')], [['dmz'], ['how', 'to']])
})

test('found letters stand out, and the title stays whole', () => {
  for (const query of ['fire', 'linux priv', 'red blue', 'fierwall', 'top']) for (const { entry, marks } of find(library, query)) {
    assert.equal(pieces(entry.title, marks).map(({ text }) => text).join(''), entry.title)
  }
  assert.deepEqual(pieces('Live Firewall', find(library, 'fire')[0].marks), [{ text: 'Live ', found: false }, { text: 'Fire', found: true }, { text: 'wall', found: false }])
})

test('every result leads somewhere, and no answer is given away', () => {
  const entries = entriesOf(pages, pets)
  assert.equal(new Set(entries.map(({ id }) => id)).size, entries.length)
  assert.ok(entries.every(entry => entry.to || entry.theme || entry.pet))
  const secret = [...labs.map(lab => lab.checkpoint.hint), ...cases.flatMap(item => [item.mentor, item.closing, ...item.questions.map(question => question.hint)])]
  const text = JSON.stringify(entries)
  for (const line of secret) assert.ok(!text.includes(JSON.stringify(line).slice(1, -1)), line)
  // Without a mouse there are no pets to choose.
  assert.ok(entriesOf(pages, []).every(({ kind }) => kind !== 'Pet'))
})
