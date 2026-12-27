const { z } = require('zod');

const completeTask = z.object({
  score: z.number().min(0).max(100).optional(), // only used by the quiz task
}).prefault({}); // the body is optional (lesson/lab/ctf send nothing)

module.exports = { completeTask };
