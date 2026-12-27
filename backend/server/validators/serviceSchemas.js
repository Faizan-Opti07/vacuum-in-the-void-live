const { z } = require('zod');

const upper = (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v);
const cve = z.string().trim().regex(/^CVE-\d{4}-\d{4,}$/i, 'Format: CVE-2021-44228');

const create = z.object({
  port_number: z.number().int().min(1).max(65535),
  protocol: z.preprocess(upper, z.enum(['TCP', 'UDP'])).default('TCP'),
  service_name: z.string().trim().min(1).max(50),
  service_version: z.string().trim().min(1).max(50).default('1.0.0'),
  cve_id: cve.nullable().optional(),
  is_vulnerable: z.boolean().optional(),
});

const update = z
  .object({
    port_number: z.number().int().min(1).max(65535),
    protocol: z.preprocess(upper, z.enum(['TCP', 'UDP'])),
    service_name: z.string().trim().min(1).max(50),
    service_version: z.string().trim().min(1).max(50),
    cve_id: cve.nullable(),
    is_vulnerable: z.boolean(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Provide at least one field');

module.exports = { create, update };
