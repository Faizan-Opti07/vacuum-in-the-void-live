import assert from 'node:assert/strict'
import { test } from 'node:test'
import { certificateNumber, judge, sheetText, type Verification } from '@/features/certificates/certificate'
import { courseProgress } from '@/features/certificates/course'
import { dailyLesson, dailyQuestions, PASS_SCORE, quizScore } from '@/features/mission/dailyQuiz'
import { byLevel, signed, transactionText, type Course } from '@/features/wallet/wallet'
import { lessons } from '@/features/learn/lessons'
import { labs } from '@/features/labs/catalog/labs'
import { sha256 } from '@/shared/sha256'
import { api, ApiError, NOT_SUPPORTED } from '@/shared/api'

const right = (questions: ReturnType<typeof dailyQuestions>) => Object.fromEntries(questions.map((item, index) => [index, item.answer]))

test('every day has five different questions, and all lessons get their turn', () => {
  const seen = new Set<string>()
  for (let day = 1; day <= 30; day += 1) {
    const date = `2026-12-${String(day).padStart(2, '0')}`
    const questions = dailyQuestions(date)
    assert.equal(new Set(questions.map(item => item.question)).size, 5, date)
    assert.deepEqual(questions.slice(0, 3), dailyLesson(date).quiz, date)
    seen.add(dailyLesson(date).id)
  }
  assert.equal(seen.size, lessons.length)
})

test('four of five right passes the quiz, three do not', () => {
  const questions = dailyQuestions('2026-12-23')
  const wrong = (count: number) => ({ ...right(questions), ...Object.fromEntries(Array.from({ length: count }, (_, index) => [index, -1])) })
  assert.equal(quizScore(questions, wrong(0)), 100)
  assert.ok(quizScore(questions, wrong(1)) >= PASS_SCORE)
  assert.ok(quizScore(questions, wrong(2)) < PASS_SCORE)
  assert.equal(quizScore(questions, {}), 0)
})

test('certificate numbers are accepted in any letter case, other text is not', () => {
  assert.equal(certificateNumber(' vv-2026-ab3de9 '), 'VV-2026-AB3DE9')
  for (const text of ['', 'public-key', 'VV-2026-AB3', '../auth/me', 'VV-2026-AB3DE9/x']) assert.equal(certificateNumber(text), null, text)
})

test('the wallet groups modules by level and names every kind of change', () => {
  const course = (module_id: string, level: number): Course => ({ module_id, title: `Title ${module_id}`, level, level_name: `Level ${level}`, cost: 100, free_core: false, unlocked: false, access: 'LOCKED', can_afford: true })
  const courses = [course('MOD-01', 1), course('MOD-07', 2), course('MOD-02', 1)]
  assert.deepEqual(byLevel(courses).map(group => group.courses.map(item => item.module_id)), [['MOD-01', 'MOD-02'], ['MOD-07']])
  assert.equal(transactionText({ transaction_type: 'COURSE_BUY', reference_id: 'MOD-07' }, courses), 'Title MOD-07')
  assert.equal(transactionText({ transaction_type: 'COURSE_BUY', reference_id: 'MOD-99' }, courses), 'MOD-99')
  assert.equal(transactionText({ transaction_type: 'NEW_KIND', reference_id: null }, courses), 'Other')
  assert.equal(signed(-100), '−100')
  assert.equal(signed(50), '+50')
})

test('a missing route and a missing record are told apart', async t => {
  const answer = (message: string) => t.mock.method(globalThis, 'fetch', async () => Response.json({ success: false, message }, { status: 404 }))
  for (const message of ['Route not found', 'Route not found: GET /api/wallet']) {
    answer(message)
    await assert.rejects(api('/wallet'), (error: unknown) => error instanceof ApiError && error.message === NOT_SUPPORTED)
  }
  answer('No certificate with this id')
  await assert.rejects(api('/verify/VV-2026-AB3DE9'), (error: unknown) => error instanceof ApiError && error.status === 404 && error.message === 'No certificate with this id')
})

const real = (part: Partial<Verification> = {}): Verification => ({
  certificate_id: 'VV-2026-AB3DE9', status: 'VALID', checks: { hash_matches: true, signature_valid: true, revoked: false },
  certificate: { student: 'ayesha', name: 'Ayesha Khan', course: 'Practical Cybersecurity', tested_scope: 'All', evidence: { labs: 23, lessons: 6, investigations: 3 }, issued_at: '2026-12-23T10:00:00Z' },
  algorithm: 'RSA-2048 / SHA-256', sha256: sha256('signed text'), signature: 'x', canonical_payload: 'signed text', ...part,
})

test('a certificate is only real when the browser and the QR code agree with the server', () => {
  const own = sha256('signed text')
  assert.equal(judge(real(), own, null), 'VALID')
  assert.equal(judge(real(), own, own.slice(0, 16)), 'VALID')
  assert.equal(judge(real(), own, sha256('other').slice(0, 16)), 'WRONG_CODE')
  for (const short of ['', own.slice(0, 3)]) assert.equal(judge(real(), own, short), 'WRONG_CODE')
  assert.equal(judge(real(), sha256('signed text!'), null), 'TAMPERED') // The server says yes, the browser does not agree.
  assert.equal(judge(real({ status: 'REVOKED' }), own, own.slice(0, 16)), 'REVOKED')
})

test('both kinds of certificate have words to print', () => {
  assert.match(sheetText(real())!.line, /23 labs, 6 lessons and 3 investigations/)
  const network = sheetText(real({ certificate: { student: 'ayesha', course: 'Network Defense', practical_score: 86, tested_scope: 'x', evidence: {}, issued_at: '2026-12-23T10:00:00Z' } }))!
  assert.equal(network.name, 'ayesha')
  assert.match(network.line, /86 out of 100/)
  assert.equal(sheetText(real({ certificate: null })), null)
})

test('the course is complete only with every lab, lesson and investigation', () => {
  const all = { completedLabs: labs, lessonsDone: lessons.map(lesson => lesson.id), casesDone: ['a', 'b', 'c'] }
  assert.equal(courseProgress(all).complete, true)
  assert.equal(courseProgress({ ...all, completedLabs: labs.slice(1) }).complete, false)
  assert.equal(courseProgress({ completedLabs: [], lessonsDone: [], casesDone: [] }).done, 0)
})
