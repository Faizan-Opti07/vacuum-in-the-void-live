// Short messages to every copy of the server. With Redis they reach all copies at once (publish/subscribe);
// without Redis they go through scripts/cluster.js, which started the copies. Copies on different computers need Redis.
const { EventEmitter } = require('node:events');
const { randomUUID } = require('node:crypto');
const cache = require('./cache');

const CHANNEL = 'vitv:bus';
const me = randomUUID();
const events = new EventEmitter();
let listener = null;

/** Tells the other copies only. */
function tellOthers(name, value) {
  const message = { from: me, name, value };
  const redis = cache.redisClient();
  if (redis && listener?.isReady) redis.publish(CHANNEL, JSON.stringify(message)).catch(() => { /* the other copies check once a minute */ });
  else if (process.connected) process.send({ bus: message });
}
/** Tells everybody, this copy too. */
function emit(name, value) { events.emit(name, value); tellOthers(name, value); }
function receive({ from, name, value }) { if (from !== me) events.emit(name, value); }
process.on('message', (message) => { if (message?.bus) receive(message.bus); });
process.on('disconnect', () => process.exit()); // cluster.js is gone, so nobody would stop this copy any more
const on = (name, fn) => { events.on(name, fn); return () => events.off(name, fn); };

// Called at server start, after cache.init(). Listening needs a connection of its own.
async function init() {
  const redis = cache.redisClient();
  if (!redis) return;
  try {
    listener = redis.duplicate();
    listener.on('error', () => { /* reported once by the cache */ });
    await listener.connect();
    await listener.subscribe(CHANNEL, (text) => {
      try { receive(JSON.parse(text)); } catch (err) { console.error('[bus]', err.message); }
    });
  } catch (err) { console.warn('[bus] not connected:', err.message); }
}
async function close() { try { await listener?.close(); } catch { /* already closed */ } }

module.exports = { emit, tellOthers, on, init, close };
