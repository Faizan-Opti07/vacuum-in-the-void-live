const { z } = require('zod');
const { parseCidr } = require('../utils/ip');
const { run } = require('./attackSchemas');

const upper = (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v);
const cidr = z.string().trim().min(1).refine((v) => parseCidr(v) !== null, 'Use 10.0.0.0/24, a single IP like 10.0.0.5, or ANY');

const changes = z.object({
  add_rules: z.array(z.object({
    device_id: z.string().uuid(),
    source_cidr: cidr,
    destination_cidr: cidr,
    protocol: z.preprocess(upper, z.enum(['ANY', 'TCP', 'UDP', 'ICMP'])).default('ANY'),
    destination_port: z.number().int().min(1).max(65535).nullable().optional(),
    action: z.preprocess(upper, z.enum(['ALLOW', 'BLOCK'])),
  })).default([]),
  remove_rule_ids: z.array(z.string().uuid()).default([]),
  set_services: z.array(z.object({
    service_id: z.string().uuid(),
    service_version: z.string().trim().min(1).max(50).optional(),
    is_vulnerable: z.boolean().optional(),
    cve_id: z.string().trim().regex(/^CVE-\d{4}-\d{4,}$/i).nullable().optional(),
  })).default([]),
  set_links: z.array(z.object({ connection_id: z.string().uuid(), is_active: z.boolean() })).default([]),
}).prefault({});

const whatIf = z.object({ changes }).prefault({}); // body optional: re-run with no changes

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  network_id: z.string().uuid().optional(),
});

module.exports = { run, whatIf, listQuery };
