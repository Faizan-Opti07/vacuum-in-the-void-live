const { z } = require('zod');
const { xp } = require('../services/labProgress');

const stamp = z.number().int().nonnegative();
const known = (group) => z.string().refine((id) => Object.hasOwn(xp[group], id), 'Unknown id');

const save = z.object({
  labs: z.record(known('labs'), z.object({ completed: z.array(z.number().int().min(0).max(4)).max(5), answered: z.boolean(), earned: z.boolean(), updatedAt: stamp })),
  lessons: z.record(known('lessons'), z.object({ step: z.number().int().min(0).max(50), done: z.boolean(), updatedAt: stamp })),
  cases: z.record(known('cases'), z.object({ solved: z.array(z.string().max(40)).max(12), done: z.boolean(), updatedAt: stamp })),
  guides: z.record(known('labs'), z.object({ tried: z.array(z.string().max(600)).length(3), nudge: z.array(z.boolean()).length(3), answer: z.array(z.boolean()).length(3), updatedAt: stamp })).default({}),
  pledgedAt: stamp.default(0),
  activity: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.number().int().min(0).max(1000)),
});

module.exports = { save };
