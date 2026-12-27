// What this copy of the server knows about the other copies. scripts/cluster.js starts them and tells each one who is running.
const { randomUUID } = require('node:crypto');
const httpError = require('../utils/httpError');

let running = null; // { 3002: true, 3003: false }, only when cluster.js started this copy
const waiting = new Map();

process.on('message', (message) => {
  if (message?.copies) running = message.copies;
  if (message?.stopping) { waiting.get(message.stopping.id)?.(message.stopping); waiting.delete(message.stopping.id); }
});

const own = () => Number(process.env.PORT) || 3000;

// Copies in separate containers (Docker) have no parent process: each one says "I am here" in Redis.
if (process.env.COPY_PORTS) {
  const cache = require('./cache');
  const ports = process.env.COPY_PORTS.split(',').map(Number);
  setInterval(async () => {
    await cache.set(`copy:${own()}`, true, 6);
    const up = await Promise.all(ports.map(async (port) => Boolean(await cache.get(`copy:${port}`))));
    running = Object.fromEntries(ports.map((port, i) => [port, up[i]]));
  }, 2000).unref();
}
const list = () => Object.entries(running ?? { [own()]: true }).map(([port, up]) => ({ port: Number(port), up }));

/** Only for showing it on a computer where the project is developed, never on a real server. */
const canStop = () => process.env.NODE_ENV === 'development' && process.connected === true && list().length > 1;

/** Asks cluster.js to switch off one copy, as if it had crashed. It is started again by itself. Resolves to its port. */
async function stopOne() {
  if (!canStop()) throw httpError(409, 'There is only one copy of the server. Start several with: npm run dev:balanced');
  const id = randomUUID();
  const answer = await new Promise((done) => {
    waiting.set(id, done);
    process.send({ stopCopy: { id } });
    setTimeout(() => { if (waiting.delete(id)) done({}); }, 2000).unref();
  });
  if (!answer.port) throw httpError(409, answer.reason || 'No copy could be switched off. Try again in a moment.');
  return answer.port;
}

module.exports = { list, own, canStop, stopOne };
