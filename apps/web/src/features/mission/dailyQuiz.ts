import { lessons, type Lesson, type QuizQuestion } from '@/features/learn/lessons'

/** The server asks for 80%: four of the five questions. */
export const PASS_SCORE = 80

const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000)

/** A different lesson each day, in order. `date` is the learner's own day as the server sees it: 2026-12-23. */
export const dailyLesson = (date: string): Lesson => lessons[dayNumber(date) % lessons.length]

/** The three questions of today's lesson, then one from each of the next two lessons. */
export function dailyQuestions(date: string): QuizQuestion[] {
  const day = dayNumber(date)
  const others = [1, 2].map(step => lessons[(day + step) % lessons.length].quiz)
  return [...dailyLesson(date).quiz, ...others.map(quiz => quiz[day % quiz.length])]
}

export function quizScore(questions: QuizQuestion[], picked: Record<number, number>) {
  return Math.round(questions.filter((item, index) => picked[index] === item.answer).length / questions.length * 100)
}
