// Rate-limit counters shared through Redis, so every server copy behind the load balancer
// counts the SAME requests. If Redis is not connected it falls back to a per-server Map.
const cache = require('./cache');

class HybridRateLimitStore {
  constructor(name) {
    this.prefix = `vitv:rl:${name}:`;
    this.windowMs = 60000;
    this.mem = new Map();
  }

  init(options) {
    this.windowMs = options.windowMs;
    setInterval(() => { // forget expired memory counters
      const now = Date.now();
      for (const [k, e] of this.mem) if (e.reset <= now) this.mem.delete(k);
    }, this.windowMs).unref();
  }

  async increment(key) {
    const redis = cache.redisClient();
    if (redis) {
      try {
        const k = this.prefix + key;
        const [hits, ttl] = await redis.multi().incr(k).pTTL(k).exec();
        let remaining = Number(ttl);
        if (remaining < 0) { await redis.pExpire(k, this.windowMs); remaining = this.windowMs; } // first hit starts the window
        return { totalHits: Number(hits), resetTime: new Date(Date.now() + remaining) };
      } catch (_) { /* Redis hiccup: use memory below */ }
    }
    const now = Date.now();
    let e = this.mem.get(key);
    if (!e || e.reset <= now) { e = { hits: 0, reset: now + this.windowMs }; this.mem.set(key, e); }
    e.hits += 1;
    return { totalHits: e.hits, resetTime: new Date(e.reset) };
  }

  async decrement(key) {
    const redis = cache.redisClient();
    if (redis) { try { await redis.decr(this.prefix + key); return; } catch (_) { /* fall through */ } }
    const e = this.mem.get(key);
    if (e) e.hits = Math.max(0, e.hits - 1);
  }

  async resetKey(key) {
    const redis = cache.redisClient();
    if (redis) { try { await redis.del(this.prefix + key); } catch (_) { /* ignore */ } }
    this.mem.delete(key);
  }
}

module.exports = { HybridRateLimitStore };
