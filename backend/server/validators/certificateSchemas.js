const { z } = require('zod');

// The name printed on a certificate, in any alphabet. It is signed, so it cannot be changed later.
exports.issueCourse = z.object({
  name: z.string().transform((text) => text.normalize('NFC').trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(2, 'Type your name').max(60, 'Use at most 60 characters')
      .regex(/^[\p{L}\p{M}][\p{L}\p{M}\p{N} .'’_-]*$/u, 'Use letters, spaces, dots, hyphens and apostrophes only')),
});
