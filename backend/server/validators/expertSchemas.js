const { z } = require('zod');

// The same list is on the website: apps/web/src/features/experts/skills.ts
const SKILLS = ['penetration-testing', 'soc', 'incident-response', 'network-security', 'cloud-security', 'application-security', 'digital-forensics', 'malware-analysis', 'threat-intelligence', 'cryptography', 'governance', 'security-engineering'];

const line = (most, what) => z.string().trim().min(2, `Enter ${what}`).max(most, `Use at most ${most} characters`).regex(/^[^\p{Cc}<>]*$/u, 'Use plain text without < or >');
const paragraph = (most) => z.string().trim().max(most, `Use at most ${most} characters`);

// Only a real public https address: it is shown to every visitor and opened by an admin.
const profile = z.string().trim().max(300).refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(url.hostname);
  } catch { return false; }
}, 'Enter the full address of your public profile, starting with https://');

exports.SKILLS = SKILLS;
exports.apply = z.object({
  full_name: line(80, 'your full name'),
  headline: line(100, 'your job title'),
  company: z.union([z.literal('').transform(() => null), z.null(), line(80, 'your company')]).optional().transform((value) => value ?? null),
  years: z.number({ error: 'Enter a number' }).int('Enter a whole number').min(0, 'Enter 0 or more').max(60, 'Enter at most 60'),
  skills: z.array(z.enum(SKILLS)).min(1, 'Choose at least one field').max(5, 'Choose at most 5 fields').transform((list) => [...new Set(list)]),
  bio: paragraph(600).refine((value) => value.length >= 40, 'Write at least 40 characters about your work'),
  profile_url: profile,
}).strict();

exports.review = z.object({
  verified: z.boolean(),
  note: paragraph(300).default(''),
  proof_seen: z.boolean().default(false),
}).strict()
  .refine((value) => !value.verified || value.proof_seen, { path: ['proof_seen'], message: 'First check that the code is on the profile page' })
  .refine((value) => value.verified || value.note.length >= 5, { path: ['note'], message: 'Tell the person why, in a few words' });

const DAY = 24 * 60 * 60 * 1000;
exports.session = z.object({
  title: line(100, 'a title'),
  about: paragraph(500).default(''),
  // Missing means: now
  starts_at: z.string().datetime({ offset: true, message: 'Choose a day and a time' }).optional(),
  minutes: z.number().int().min(15, 'At least 15 minutes').max(120, 'At most 2 hours'),
  seats: z.number().int().min(1, 'At least 1 seat').max(12, 'At most 12 seats'),
}).strict().refine(({ starts_at: at }) => !at || (Date.parse(at) > Date.now() - 60000 && Date.parse(at) < Date.now() + 90 * DAY), { path: ['starts_at'], message: 'Choose a time in the next 90 days' });
