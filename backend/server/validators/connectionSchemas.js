const { z } = require('zod');

const create = z
  .object({
    source_device_id: z.string().uuid(),
    target_device_id: z.string().uuid(),
    cost_metric: z.number().int().min(0).default(1),
    bandwidth_mbps: z.number().int().min(1).default(1000),
  })
  .refine((o) => o.source_device_id !== o.target_device_id, {
    message: 'A device cannot be linked to itself',
    path: ['target_device_id'],
  });

const update = z
  .object({
    cost_metric: z.number().int().min(0),
    bandwidth_mbps: z.number().int().min(1),
    is_active: z.boolean(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Provide at least one field');

module.exports = { create, update };
