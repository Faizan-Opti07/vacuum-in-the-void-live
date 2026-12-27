import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { chooseMove } from '@/features/battle/computer'
import { nextDuel, noDuel, sealed, type Duel } from '@/features/battle/duel'
import { blueMoves, GOAL, machines, movesOf, newBattle, play, redMoves, replay, ROUNDS, sameMove, type Battle, type BlueMove, type Move, type RedMove, type Side } from '@/features/battle/rules'
import { describe, reference, tell } from '@/features/battle/words'
import { sha256 } from '@/shared/sha256'
import { backendFile } from './backendFile'

const wait = { type: 'wait' } as const
const at = (state: Partial<Battle>): Battle => ({ ...newBattle(), ...state })
const held = (some: Partial<Battle['held']>) => ({ ...newBattle().held, ...some })
/** The same "chance" in every run. */
function dice(seed: number) {
  let now = seed
  return () => { now = (now + 0x6d2b79f5) | 0; let t = Math.imul(now ^ (now >>> 15), 1 | now); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

test('the backend has the same rules as the website', () => {
  const folder = mkdtempSync(join(tmpdir(), 'rules-'))
  try {
    const compiler = join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin/tsc')
    execFileSync(process.execPath, [compiler, '-p', 'scripts/battle-rules.json', '--outDir', folder], { cwd: new URL('..', import.meta.url) })
    for (const file of ['rules.js', 'duel.js']) {
      const copy = readFileSync(backendFile(`services/battle/${file}`), 'utf8')
      assert.equal(copy.replaceAll('\r\n', '\n'), readFileSync(join(folder, file), 'utf8').replaceAll('\r\n', '\n'), `${file} is old. Run: npm run rules in the folder of the website`)
    }
  } finally { rmSync(folder, { recursive: true, force: true }) }
})

test('Red can only start at the website or with a fake email', () => {
  const first = redMoves(newBattle()).map(move => 'at' in move ? `${move.type} ${move.at}` : move.type)
  assert.deepEqual(first.sort(), ['exploit web', 'phish', 'prepare', 'wait'])
  // An impossible move counts as waiting.
  assert.equal(play(newBattle(), { type: 'exploit', at: 'db' }, wait).red.type, 'wait')
  assert.equal(play(newBattle(), 'nonsense', null).blue.type, 'wait')
})

test('Blue’s protection stops an attack of the same round', () => {
  const cases: Array<[Battle, RedMove, BlueMove, string]> = [
    [newBattle(), { type: 'exploit', at: 'web' }, { type: 'patch', at: 'web' }, 'patched'],
    [newBattle(), { type: 'exploit', at: 'web' }, { type: 'watch', at: 'web' }, 'caught'],
    [newBattle(), { type: 'phish' }, { type: 'warn' }, 'warned'],
    [at({ held: held({ pc: 1 }) }), { type: 'exploit', at: 'files' }, { type: 'cut', link: 'pc-files' }, 'cut'],
    [at({ passwords: true }), { type: 'login', at: 'web' }, { type: 'mfa', at: 'web' }, 'mfa'],
    [at({ passwords: true }), { type: 'login', at: 'web' }, { type: 'reset' }, 'reset'],
    // A real password looks like normal work, so watching does not help.
    [at({ passwords: true }), { type: 'login', at: 'web' }, { type: 'watch', at: 'web' }, 'done'],
    [newBattle(), { type: 'exploit', at: 'web' }, { type: 'patch', at: 'pc' }, 'done'],
  ]
  for (const [state, red, blue, result] of cases) assert.equal(play(state, red, blue).result, result, `${red.type} against ${blue.type}`)
})

test('an unknown flaw beats the updates once, and a back door survives one restore', () => {
  const ready = play(at({ patched: ['web'] }), { type: 'prepare' }, wait).after
  const inside = play(ready, { type: 'exploit', at: 'web' }, wait)
  assert.deepEqual([inside.result, inside.after.held.web, inside.after.flaw], ['done', 1, false])
  const hidden = play(inside.after, { type: 'hide', at: 'web' }, wait).after
  const once = play(hidden, wait, { type: 'restore', at: 'web' })
  assert.deepEqual([once.restored, once.after.held.web], ['back-door', 1])
  assert.equal(play(once.after, wait, { type: 'restore', at: 'web' }).after.held.web, 0)
})

test('data leaves every machine that Red holds, and both ways to win work', () => {
  assert.equal(play(at({ held: held({ web: 1, files: 1, db: 2 }) }), wait, wait).taken, 6)
  const lost = play(at({ held: held({ db: 1 }), stolen: GOAL - 1 }), wait, wait).after
  assert.deepEqual([lost.winner, lost.end, lost.stolen], ['red', 'data', GOAL])
  const time = play(at({ round: ROUNDS }), wait, wait).after
  assert.deepEqual([time.winner, time.end], ['blue', 'time'])
  assert.deepEqual([redMoves(time), blueMoves(time)], [[], []])
})

test('every match ends in time, can be played again and is told in whole sentences', () => {
  const random = dice(7)
  for (let match = 0; match < 300; match += 1) {
    let state = newBattle()
    const moves: Array<[RedMove, BlueMove]> = []
    while (!state.winner) {
      const [reds, blues] = [redMoves(state), blueMoves(state)]
      const outcome = play(state, reds[Math.floor(random() * reds.length)], blues[Math.floor(random() * blues.length)])
      moves.push([outcome.red, outcome.blue])
      for (const text of [...Object.values(tell(outcome)), describe(outcome.red, state).title, describe(outcome.blue, state).text]) assert.match(text, /^[A-Z][^{}]{3,}$/, text)
      for (const text of Object.values(tell(outcome))) assert.ok(text.endsWith('.') && !/undefined|null|the the/.test(text), text)
      for (const move of [outcome.red, outcome.blue]) assert.equal(reference(move) === null, move.type === 'wait')
      assert.ok(outcome.after.stolen <= GOAL && machines.every(machine => outcome.after.held[machine] >= 0))
      state = outcome.after
    }
    assert.ok(moves.length <= ROUNDS)
    assert.deepEqual(replay(moves).at(-1)!.after, state)
  }
})

test('two people: a move is only seen when both have chosen, and nobody can change it', () => {
  let duel: Duel = noDuel()
  const step = (by: string, body: Record<string, unknown>) => { duel = nextDuel(duel, by, body, sha256) }
  const lock = (by: string, move: Move, salt: string) => step(by, { type: 'lock', game: 1, round: duel.battle.round, hash: sha256(sealed(1, duel.battle.round, move, salt)) })
  const open = (by: string, move: Move | null, salt: string) => step(by, { type: 'open', game: 1, round: duel.battle.round, move, salt })
  step('ann', { type: 'start', side: 'red', other: 'ben', game: 1 })
  step('ben', { type: 'start', side: 'red', other: 'ann', game: 2 }) // not in the middle of a match
  assert.deepEqual([duel.red, duel.blue, duel.game], ['ann', 'ben', 1])

  lock('ann', { type: 'exploit', at: 'web' }, 'a1')
  open('ann', { type: 'exploit', at: 'web' }, 'a1') // too early: Ben could see it
  assert.deepEqual(duel.opened, {})
  lock('eve', wait, 'e') // not a player
  lock('ben', { type: 'watch', at: 'pc' }, 'b1')
  lock('ben', { type: 'watch', at: 'web' }, 'b2') // a second lock changes nothing
  open('ann', { type: 'exploit', at: 'web' }, 'a1')
  open('ben', { type: 'watch', at: 'web' }, 'b2')
  assert.deepEqual([duel.battle.held.web, duel.rounds[0].blue.type, duel.broken], [1, 'wait', ['blue']])

  lock('ann', wait, 'a2'); lock('ben', { type: 'restore', at: 'web' }, 'b3'); open('ben', { type: 'restore', at: 'web' }, 'b3'); open('ann', wait, 'a2')
  assert.deepEqual([duel.battle.held.web, duel.broken, duel.battle.round], [0, [], 3])
  step('ann', { type: 'stop', game: 1 }) // only the server may do that
  step('ben', { type: 'give-up', game: 1 })
  assert.equal(duel.battle.winner, 'red')
})

test('the computer only makes possible moves and sees what it must do', () => {
  const random = dice(3)
  for (const level of ['easy', 'normal', 'hard'] as const) for (const side of ['red', 'blue'] as Side[]) {
    const state = at({ round: 9, held: held({ web: 1 }), passwords: true, patched: ['db'], stolen: 9 })
    for (let i = 0; i < 4; i += 1) { const chosen = chooseMove(state, side, level, random); assert.ok(movesOf(state, side).some(move => sameMove(move, chosen)), `${level} ${side}`) }
  }
  // Only the website is lost and everything else is closed. Blue has to restore it, or to watch it in case Red hides a back door just now.
  const last = at({ round: ROUNDS, stolen: GOAL - 1, held: held({ web: 1 }), patched: [...machines], mfa: [...machines], warnedUntil: ROUNDS })
  for (let i = 0; i < 12; i += 1) assert.match(JSON.stringify(chooseMove(last, 'blue', 'hard', random)), /"(restore|watch)","at":"web"/)
})

test('a stronger computer wins more often', () => {
  const random = dice(11)
  const wins = (side: Side, level: 'easy' | 'normal') => {
    let count = 0
    for (let match = 0; match < 24; match += 1) {
      let state = newBattle()
      while (!state.winner) state = play(state, chooseMove(state, 'red', side === 'red' ? level : 'easy', random), chooseMove(state, 'blue', side === 'blue' ? level : 'easy', random)).after
      if (state.winner === side) count += 1
    }
    return count
  }
  assert.ok(wins('blue', 'normal') > wins('blue', 'easy'))
})
