// Bloom filter: answers "definitely NOT in the set" or "MAYBE in the set".
// False positives are possible, false negatives are NOT. We use it so registration forms can
// check username/email availability without a database query for most new names.
// Storage: in-memory bit array, plus a Redis bitmap (SETBIT/GETBIT) when Redis is connected,
// so several server instances behind a load balancer share one filter.
const crypto = require('crypto');
const pool = require('../config/db');
const cache = require('./cache');
const bus = require('./bus');

const REDIS_KEY = 'vitv:bloom:identities';

class BloomFilter {
  constructor({ expectedItems = 100000, falsePositiveRate = 0.01 } = {}) {
    this.n = expectedItems;
    this.m = Math.ceil(-(expectedItems * Math.log(falsePositiveRate)) / (Math.LN2 ** 2)); // bits
    this.k = Math.max(1, Math.round((this.m / expectedItems) * Math.LN2));                 // hash functions
    this.bits = Buffer.alloc(Math.ceil(this.m / 8));
    this.added = 0;
  }

  // k bit positions from ONE sha256 (double hashing: h1 + i*h2)
  positions(item) {
    const h = crypto.createHash('sha256').update(String(item)).digest();
    const h1 = h.readUInt32BE(0);
    const h2 = (h.readUInt32BE(4) | 1) >>> 0; // >>> 0 keeps it a positive number ( | alone can turn it negative)
    const out = [];
    for (let i = 0; i < this.k; i += 1) out.push((h1 + i * h2) % this.m);
    return out;
  }

  async add(item) {
    const pos = this.positions(item);
    pos.forEach((p) => { this.bits[p >> 3] |= 1 << (p & 7); });
    this.added += 1;
    const redis = cache.redisClient();
    if (redis) {
      try {
        const multi = redis.multi();
        pos.forEach((p) => multi.setBit(REDIS_KEY, p, 1));
        await multi.exec();
      } catch (_) { /* memory copy still has it */ }
    }
  }

  /** The bits that belong to this item. One 0 is enough to know that it was never added. */
  async inspect(item) {
    const positions = this.positions(item);
    let bits = positions.map((p) => (this.bits[p >> 3] >> (p & 7)) & 1);
    const redis = cache.redisClient(); // somebody may have signed up on another copy
    if (redis && bits.includes(0)) { // all 1 in the memory is already an answer, also right after Redis lost its data
      try {
        const multi = redis.multi();
        positions.forEach((p) => multi.getBit(REDIS_KEY, p));
        const shared = await multi.exec();
        bits = bits.map((bit, i) => bit | Number(shared[i]));
      } catch (_) { /* fall back to memory */ }
    }
    return { maybe: !bits.includes(0), positions, bits };
  }

  async has(item) { return (await this.inspect(item)).maybe; }

  async stats() {
    const redis = cache.redisClient();
    let items = this.added;
    let backend = 'memory';
    if (redis) {
      try {
        const ones = Number(await redis.bitCount(REDIS_KEY));
        items = Math.round(-(this.m / this.k) * Math.log(1 - ones / this.m)); // estimate from set bits
        backend = 'redis';
      } catch (_) { /* keep memory numbers */ }
    }
    return { backend, bits: this.m, hash_functions: this.k, approx_items: items, target_false_positive_rate: 0.01 };
  }
}

const filter = new BloomFilter();
const userKey = (u) => `u:${String(u).trim().toLowerCase()}`;
const emailKey = (e) => `e:${String(e).trim().toLowerCase()}`;

// Called at server start: load every existing username and email
async function init() {
  const { rows } = await pool.query('SELECT username, email FROM users');
  for (const r of rows) {
    await filter.add(userKey(r.username));
    await filter.add(emailKey(r.email));
  }
  console.log(`[bloom] loaded ${rows.length} user(s) into the filter (${filter.m} bits, ${filter.k} hashes)`);
}

const remember = async ([username, email]) => { await filter.add(userKey(username)); await filter.add(emailKey(email)); };
bus.on('user-added', remember); // somebody signed up on another copy
const addUser = async (username, email) => { await remember([username, email]); bus.tellOthers('user-added', [username, email]); };

module.exports = { BloomFilter, filter, init, addUser, userKey, emailKey };
