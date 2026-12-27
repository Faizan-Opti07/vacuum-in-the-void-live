// Cache layer. Uses Redis when REDIS_URL is set and reachable, otherwise an in-memory Map.
// The app works either way, so a missing Redis never crashes the server.
const { createClient } = require('redis');

const PREFIX = 'vitv:';
const MAX_MEMORY_ITEMS = 500;
const mem = new Map();
let client = null;
let warned = false;
let connected = false;

async function init() {
  const url = process.env.REDIS_URL;
  if (!url) {
    console.log('[cache] REDIS_URL not set -> using in-memory cache');
    return;
  }
  try {
    client = createClient({
      url,
      // Not there at the start: go on without it. Lost later: keep trying, and use the memory meanwhile.
      socket: { connectTimeout: 3000, reconnectStrategy: (n) => (connected ? 2000 : n >= 3 ? false : 500) },
      disableOfflineQueue: true,
    });
    client.on('error', (e) => {
      if (!warned) { console.warn('[cache] Redis error:', e.message); warned = true; }
    });
    await client.connect();
    connected = true;
    console.log('[cache] Connected to Redis');
  } catch (e) {
    console.warn('[cache] Redis unavailable -> using in-memory cache:', e.message);
    try { client.disconnect(); } catch (_) { /* ignore */ }
    client = null;
  }
}

const usingRedis = () => Boolean(client && client.isReady);
const backend = () => (usingRedis() ? 'redis' : 'memory');
// The raw Redis client when connected, otherwise null (used by the Bloom filter)
const redisClient = () => (usingRedis() ? client : null);

async function get(key) {
  if (usingRedis()) {
    try {
      const v = await client.get(PREFIX + key);
      return v ? JSON.parse(v) : null;
    } catch (_) { /* fall through to memory */ }
  }
  const item = mem.get(key);
  if (!item) return null;
  if (item.exp < Date.now()) { mem.delete(key); return null; }
  return JSON.parse(item.value);
}

async function set(key, value, ttlSeconds = 300) {
  const json = JSON.stringify(value);
  if (usingRedis()) {
    try { await client.set(PREFIX + key, json, { EX: ttlSeconds }); return; } catch (_) { /* fall through */ }
  }
  if (mem.size >= MAX_MEMORY_ITEMS) mem.delete(mem.keys().next().value); // drop oldest
  mem.set(key, { value: json, exp: Date.now() + ttlSeconds * 1000 });
}

async function forget(key) {
  mem.delete(key);
  if (usingRedis()) { try { await client.del(PREFIX + key); } catch (_) { /* it ends by itself */ } }
}

// Returns { value, cache: 'HIT' | 'MISS' }. fn() only runs on a miss.
async function wrap(key, ttlSeconds, fn) {
  const hit = await get(key);
  if (hit !== null) return { value: hit, cache: 'HIT' };
  const value = await fn();
  await set(key, value, ttlSeconds);
  return { value, cache: 'MISS' };
}

async function close() {
  if (client) { try { await client.quit(); } catch (_) { /* ignore */ } }
}

module.exports = { init, get, set, forget, wrap, backend, redisClient, close };
