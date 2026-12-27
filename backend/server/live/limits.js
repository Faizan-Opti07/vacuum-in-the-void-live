// A small allowance per person and kind of message: `burst` at once, refilled by `perMinute`.
const RATES = {
  all: { perMinute: 1500, burst: 300 },
  step: { perMinute: 900, burst: 150 },
  chat: { perMinute: 40, burst: 10 },
  signal: { perMinute: 300, burst: 120 },
  at: { perMinute: 60, burst: 20 },
  // Everything about rooms, so nobody can try invite codes quickly
  room: { perMinute: 20, burst: 15 },
  ice: { perMinute: 6, burst: 6 },
  // A live session: the expert sets up a connection with every learner, all at once after a reload
  stagesignal: { perMinute: 900, burst: 280 },
  question: { perMinute: 6, burst: 4 },
  report: { perMinute: 2, burst: 3 },
};

class Limiter {
  constructor(now = Date.now) { this.now = now; this.buckets = new Map(); }

  /** True when this message is allowed. */
  take(userId, kind) {
    const { perMinute, burst } = RATES[kind];
    const name = `${userId}:${kind}`;
    const bucket = this.buckets.get(name) ?? { left: burst, at: this.now() };
    bucket.left = Math.min(burst, bucket.left + ((this.now() - bucket.at) / 60000) * perMinute);
    bucket.at = this.now();
    this.buckets.set(name, bucket);
    if (bucket.left < 1) return false;
    bucket.left -= 1;
    return true;
  }

  /** Forgets people who sent nothing for ten minutes. */
  sweep() { for (const [name, bucket] of this.buckets) if (this.now() - bucket.at > 600000) this.buckets.delete(name); }
}

module.exports = { Limiter };
