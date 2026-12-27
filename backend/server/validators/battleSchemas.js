const { z } = require('zod');
const { cuttable, machines, ROUNDS } = require('../services/battle/rules');

const at = z.enum(machines);
const red = z.union([
  z.object({ type: z.enum(['exploit', 'login', 'dump', 'hide']), at }).strict(),
  z.object({ type: z.enum(['phish', 'prepare', 'wait']) }).strict(),
]);
const blue = z.union([
  z.object({ type: z.enum(['patch', 'mfa', 'restore', 'watch']), at }).strict(),
  z.object({ type: z.enum(['cut']), link: z.enum(cuttable) }).strict(),
  z.object({ type: z.enum(['warn', 'reset', 'wait']) }).strict(),
]);

const save = z.object({
  id: z.string().uuid(), side: z.enum(['red', 'blue']), level: z.enum(['easy', 'normal', 'hard']),
  moves: z.array(z.tuple([red, blue])).min(1).max(ROUNDS), gave_up: z.boolean(),
}).strict();

module.exports = { save };
