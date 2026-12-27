const { z } = require('zod');

const upper = (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v);
const lower = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v);

const params = z.object({
  port: z.number().int().min(1).max(65535).optional(),
  protocol: z.preprocess(upper, z.enum(['TCP', 'UDP'])).optional(),
  password_strength: z.preprocess(lower, z.enum(['weak', 'strong'])).optional(), // BRUTE_FORCE
  has_credentials: z.boolean().optional(),                                       // EXPLOIT needing credentials
});

const run = z
  .object({
    attack_type: z.preprocess(upper, z.enum(['PORT_SCAN', 'BRUTE_FORCE', 'EXPLOIT', 'LATERAL_MOVE'])),
    attacker_device_id: z.string().uuid(),
    target_device_id: z.string().uuid(),
    params: params.prefault({}),
  })
  .refine((o) => o.attacker_device_id !== o.target_device_id, {
    message: 'Attacker and target must be different devices',
    path: ['target_device_id'],
  });

module.exports = { run };
