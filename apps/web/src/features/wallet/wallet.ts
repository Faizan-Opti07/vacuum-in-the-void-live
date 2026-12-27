/** What the server sends for GET /wallet and GET /courses. */
export interface Transaction { transaction_id: string; amount: number; transaction_type: string; reference_id: string | null; created_at: string }
export interface Wallet { token_balance: number; lifetime_xp: number; unlocked_tier: string; streak: number; transactions: Transaction[] }
export interface Course { module_id: string; title: string; level: number; level_name: string; cost: number; free_core: boolean; unlocked: boolean; access: 'FREE_CORE' | 'PURCHASED' | 'LOCKED'; can_afford: boolean }

const names: Record<string, string> = { STARTER_GRANT: 'Welcome tokens', MISSION_REWARD: 'Daily mission finished', COURSE_BUY: 'Module unlocked', CTF_HINT: 'Hint' }

export function transactionText({ transaction_type: type, reference_id: reference }: Pick<Transaction, 'transaction_type' | 'reference_id'>, courses: Course[]) {
  if (type === 'COURSE_BUY') return courses.find(course => course.module_id === reference)?.title ?? reference ?? names.COURSE_BUY
  return names[type] ?? 'Other'
}

export const signed = (amount: number) => `${amount < 0 ? '−' : '+'}${Math.abs(amount).toLocaleString()}`

/** The catalogue in its own order, one group per level. */
export function byLevel(courses: Course[]) {
  const groups = new Map<number, { level: number; name: string; courses: Course[] }>()
  for (const course of courses) {
    const group = groups.get(course.level) ?? { level: course.level, name: course.level_name, courses: [] }
    group.courses.push(course)
    groups.set(course.level, group)
  }
  return [...groups.values()].sort((a, b) => a.level - b.level)
}
