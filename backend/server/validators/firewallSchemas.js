const { z } = require('zod');
const { parseCidr, parseIPv4 } = require('../utils/ip');

const upper = (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v);

const cidrField = z
  .string()
  .trim()
  .min(1)
  .refine((v) => parseCidr(v) !== null, 'Use 10.0.0.0/24, a single IP like 10.0.0.5, or ANY');
const ipv4 = z.string().trim().refine((v) => parseIPv4(v) !== null, 'Invalid IPv4 address');
const action = z.preprocess(upper, z.enum(['ALLOW', 'BLOCK']));
const protocol = z.preprocess(upper, z.enum(['ANY', 'TCP', 'UDP', 'ICMP']));
const port = z.number().int().min(1).max(65535);

const create = z.object({
  priority: z.number().int().min(1).max(100000).optional(), // omitted -> added at the end
  source_cidr: cidrField,
  destination_cidr: cidrField,
  protocol: protocol.default('ANY'),
  destination_port: port.nullable().optional(),
  action,
});

const update = z
  .object({
    priority: z.number().int().min(1).max(100000),
    source_cidr: cidrField,
    destination_cidr: cidrField,
    protocol,
    destination_port: port.nullable(),
    action,
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Provide at least one field');

const reorder = z.object({
  order: z.array(z.string().uuid()).min(1), // rule_ids in the NEW order (first = priority 1)
});

const test = z.object({
  source_ip: ipv4,
  destination_ip: ipv4,
  protocol: z.preprocess(upper, z.enum(['TCP', 'UDP', 'ICMP'])).default('TCP'),
  port: port.optional(),
});

module.exports = { create, update, reorder, test };
