const { z } = require('zod');

const upper = (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v);

const pathQuery = z.object({
  from: z.string().uuid(),
  to: z.string().uuid(),
  weighted: z.enum(['true', 'false']).default('true'), // true = Dijkstra (cost), false = BFS (hops)
});

const reachability = z.object({
  source_device_id: z.string().uuid(),
  target_device_id: z.string().uuid(),
  protocol: z.preprocess(upper, z.enum(['TCP', 'UDP', 'ICMP'])).default('TCP'),
  port: z.number().int().min(1).max(65535).optional(),
});

module.exports = { pathQuery, reachability };
