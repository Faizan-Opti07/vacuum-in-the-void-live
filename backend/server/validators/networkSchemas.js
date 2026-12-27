const { z } = require('zod');

const create = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(2000).optional(),
  is_template: z.boolean().optional(),
});

const update = create.partial().refine((o) => Object.keys(o).length > 0, 'Provide at least one field');

module.exports = { create, update };
