/** What the server sends for the certificate routes. */
export interface Certificate { certificate_id: string; course_name: string; tested_scope: string; is_revoked: boolean; issued_at: string }
export interface Requirement { id: string; met: boolean; detail: string }
export interface Eligibility { eligible: boolean; pass_score: number; course_name: string; network: { network_id: string; name: string; security_score: number | null } | null; requirements: Requirement[]; message?: string }
export interface Verification {
  certificate_id: string
  status: 'VALID' | 'REVOKED' | 'TAMPERED'
  checks: { hash_matches: boolean; signature_valid: boolean; revoked: boolean }
  /** Null when the stored text can no longer be read. */
  certificate: {
    student: string
    /** Only on certificates for the whole course; the learner chose it. */
    name?: string
    course: string
    /** Only on certificates for the network assessment. */
    practical_score?: number
    tested_scope: string
    evidence: { labs?: number; lessons?: number; investigations?: number }
    issued_at: string
  } | null
  algorithm: string
  sha256: string
  signature: string
  canonical_payload: string
}

/** The certificate for finishing every lab, lesson and investigation. Same name as in courseCertificate.js on the server. */
export const COURSE_NAME = 'Practical Cybersecurity'

/** VV-2026-AB3DE9, however it was typed. Null when it cannot be a certificate number. */
export function certificateNumber(typed: string): string | null {
  const text = typed.trim().toUpperCase()
  return /^VV-\d{4}-[A-Z0-9]{6}$/.test(text) ? text : null
}

export const longDate = (iso: string) => new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' })

export const finishedLine = (labs: number, lessons: number, investigations: number) => `Finished the whole course: ${labs} labs, ${lessons} lessons and ${investigations} investigations.`

/** The words printed on a certificate. */
export interface SheetText { name: string; course: string; line: string; number?: string; issued?: string; sha256?: string }

export function sheetText({ certificate_id: number, certificate, sha256 }: Verification): SheetText | null {
  if (!certificate) return null
  const { labs, lessons, investigations } = certificate.evidence
  const line = labs && lessons && investigations
    ? finishedLine(labs, lessons, investigations)
    : `Passed the practical assessment with a security score of ${certificate.practical_score} out of 100.`
  return { name: certificate.name ?? certificate.student, course: certificate.course, line, number, issued: certificate.issued_at, sha256 }
}

export type Verdict = Verification['status'] | 'WRONG_CODE'

/**
 * The page does not take the server's word for the fingerprint: `own` is worked out in this browser from the signed text.
 * `code` is the start of the fingerprint in the scanned QR code, if there was one.
 */
export function judge(answer: Verification, own: string, code: string | null): Verdict {
  if (answer.status === 'TAMPERED' || own !== answer.sha256) return 'TAMPERED'
  if (code !== null && (code.length < 16 || !own.startsWith(code.toLowerCase()))) return 'WRONG_CODE'
  return answer.status
}
