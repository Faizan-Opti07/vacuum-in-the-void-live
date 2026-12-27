export interface Expert { id: string; username: string; full_name: string; headline: string; company: string | null; years: number; skills: string[]; bio: string; profile_url: string; /** Made up for testing, not a real person */ is_sample: boolean; verified_at: string; sessions_held: number }
export interface OwnExpert extends Omit<Expert, 'username' | 'verified_at' | 'sessions_held' | 'is_sample'> { proof_code: string; status: 'pending' | 'verified' | 'rejected'; review_note: string | null }
export interface Application extends Expert { status: OwnExpert['status']; proof_code: string; version: number; review_note: string | null; created_at: string; reviewed_by: string | null }
export interface LiveSession {
  id: string; title: string; about: string; starts_at: string; minutes: number; seats: number; taken: number; status: 'planned' | 'live'; mine: boolean
  expert: { id: string; full_name: string; headline: string; company: string | null; is_sample: boolean }
}

/** The same list is on the server: validators/expertSchemas.js */
export const skills: Record<string, string> = {
  'penetration-testing': 'Penetration testing', soc: 'Security operations (SOC)', 'incident-response': 'Incident response', 'network-security': 'Network security',
  'cloud-security': 'Cloud security', 'application-security': 'Application security', 'digital-forensics': 'Digital forensics', 'malware-analysis': 'Malware analysis',
  'threat-intelligence': 'Threat intelligence', cryptography: 'Cryptography', governance: 'Governance and compliance', 'security-engineering': 'Security engineering',
}
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('')
export const job = ({ headline, company }: { headline: string; company: string | null }) => company ? `${headline}, ${company}` : headline

/** An expert may start, and learners may come in, this long before the planned time. */
export const EARLY_MS = 15 * 60 * 1000
export const canEnter = (session: LiveSession, now = Date.now()) => session.status === 'live' || Date.parse(session.starts_at) - now <= EARLY_MS

const day = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
/** In the visitor's own time zone. */
export function when(at: string, now = new Date()) {
  const date = new Date(at)
  const days = Math.round((new Date(date).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400000)
  return `${days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : day.format(date)}, ${clock.format(date)}`
}
