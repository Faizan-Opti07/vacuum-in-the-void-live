// The Engine Room: one small request that tells how it went through the server.
// Every answer lists the parts the request passed, in order, and how many microseconds each one took.
const { createHmac } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { HybridRateLimitStore } = require('../services/rateLimitStore');
const { filter, userKey } = require('../services/bloomFilter');
const cache = require('../services/cache');
const copies = require('../services/copies');
const userModel = require('../models/userModel');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');

const TRIPS = 30;
const WINDOW_MS = 15 * 1000;
const CACHE_SECONDS = 10;

// Tokens of the Engine Room have their own key, so they never open an account, and a real session never works here.
// It is worked out from JWT_SECRET, so that every copy of the server has the same one.
const AUDIENCE = 'engine-room';
const demoKey = () => createHmac('sha256', process.env.JWT_SECRET).update(AUDIENCE).digest('hex');

/** Writes down that the request is through one part, and how long that took. */
function passed(req, part, details) {
  const now = performance.now();
  req.trip.steps.push({ part, us: Math.round((now - req.trip.at) * 1000), ...details });
  req.trip.at = now;
}
const answer = (req) => ({ copy: copies.own(), total_us: Math.round((performance.now() - req.trip.began) * 1000), steps: req.trip.steps });
const refuse = (req, res, status, message) => res.status(status).json({ success: false, message, data: answer(req) });

function begin(req, res, next) {
  const now = performance.now();
  req.trip = { began: now, at: now, steps: [] };
  res.setHeader('Cache-Control', 'no-store');
  next();
}

const count = (req) => ({ limit: req.rateLimit.limit, left: req.rateLimit.remaining, reset_ms: Math.max(0, req.rateLimit.resetTime - Date.now()), shared: cache.backend() === 'redis' });
const limiter = rateLimit({
  windowMs: WINDOW_MS, limit: TRIPS, standardHeaders: true, legacyHeaders: false, store: new HybridRateLimitStore('engine'),
  handler: (req, res) => { passed(req, 'limiter', { ok: false, ...count(req) }); refuse(req, res, 429, 'Too many requests. Wait a few seconds.'); },
});
const limited = (req, res, next) => { passed(req, 'limiter', { ok: true, ...count(req) }); next(); };

const REASONS = { 'jwt must be provided': 'missing', 'jwt signature is required': 'unsigned', 'invalid signature': 'changed', 'jwt expired': 'expired' };
function checkDemoToken(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  try {
    const { role } = jwt.verify(scheme === 'Bearer' ? token : undefined, demoKey(), { algorithms: ['HS256'], audience: AUDIENCE });
    passed(req, 'token', { ok: true, role });
    return next();
  } catch (err) {
    passed(req, 'token', { ok: false, reason: REASONS[err.message] ?? 'broken' });
    return refuse(req, res, 401, 'This token is not valid.');
  }
}

/** Is this username taken? Bloom filter first, then the cache, and the database only when both cannot say it. */
const look = asyncHandler(async (req, res) => {
  const name = typeof req.query.name === 'string' ? req.query.name.trim() : '';
  if (!name || name.length > 40) throw httpError(400, 'Write a name with 1 to 40 characters');
  const { maybe, positions, bits } = await filter.inspect(userKey(name));
  passed(req, 'bloom', { ok: true, maybe, positions, bits });
  let taken = false;
  if (maybe) {
    const key = `engine:name:${name}`;
    if (req.query.forget) await cache.forget(key); // the tour wants to show the database at work
    const known = await cache.get(key);
    passed(req, 'cache', { ok: true, hit: known !== null, shared: cache.backend() === 'redis' });
    if (known === null) {
      taken = Boolean(await userModel.findByUsername(name));
      passed(req, 'database', { ok: true });
      await cache.set(key, taken, CACHE_SECONDS);
    } else taken = known;
  }
  res.json({ success: true, data: { ...answer(req), taken } });
});

exports.trip = [begin, limiter, limited, checkDemoToken, look];

exports.token = (req, res) => res.json({
  success: true, data: { token: jwt.sign({ sub: 'visitor', role: 'student' }, demoKey(), { algorithm: 'HS256', audience: AUDIENCE, expiresIn: '2h' }) },
});

exports.status = asyncHandler(async (req, res) => {
  const { bits, hash_functions: hashes, approx_items: items } = await filter.stats();
  res.json({ success: true, data: {
    copies: copies.list(), can_stop: copies.canStop(), redis: cache.backend() === 'redis',
    limit: { requests: TRIPS, seconds: WINDOW_MS / 1000 }, cache_seconds: CACHE_SECONDS, bloom: { bits, hashes, items },
  } });
});

exports.stopCopy = asyncHandler(async (req, res) => res.json({ success: true, data: { port: await copies.stopOne() } }));
