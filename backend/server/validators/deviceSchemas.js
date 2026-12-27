const { z } = require('zod');
const { parseIPv4 } = require('../utils/ip');

const upper = (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v);

const ipv4 = z.string().trim().refine((v) => parseIPv4(v) !== null, 'Invalid IPv4 address (e.g. 10.0.0.5)');
const deviceType = z.preprocess(upper, z.enum(['PC', 'ROUTER', 'FIREWALL', 'SERVER', 'DATABASE']));
const status = z.preprocess(upper, z.enum(['SECURE', 'PROBED', 'BLOCKED', 'COMPROMISED', 'PIVOT']));

const create = z.object({
  device_name: z.string().trim().min(1).max(50),
  device_type: deviceType,
  ip_address: ipv4.optional(),                              // omitted -> auto-assigned (10.0.0.x)
  subnet_mask: z.union([z.string(), z.number()]).optional(), // 24, "24" or "/24"; default 24
  pos_x: z.number().optional(),
  pos_y: z.number().optional(),
});

const update = z
  .object({
    device_name: z.string().trim().min(1).max(50),
    device_type: deviceType,
    ip_address: ipv4,
    subnet_mask: z.union([z.string(), z.number()]),
    security_status: status,
    pos_x: z.number(),
    pos_y: z.number(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Provide at least one field');

module.exports = { create, update };
