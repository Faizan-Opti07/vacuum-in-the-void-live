const { z } = require('zod');

const ask = z.object({ question: z.string().trim().min(1).max(160) });

module.exports = { ask };
