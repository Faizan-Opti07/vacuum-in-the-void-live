// Rate limiting. Counters live in Redis when it is connected (shared by all server copies behind
// the load balancer); otherwise they are kept in memory (per server).
const rateLimit = require('express-rate-limit');
const { HybridRateLimitStore } = require('../services/rateLimitStore');

const make = (name, windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
    store: new HybridRateLimitStore(name),
  });

// General API limit: 200 requests / 15 min per IP. A class sharing one internet connection needs more: set API_RATE_LIMIT
const apiLimiter = make('api', 15 * 60 * 1000, Number(process.env.API_RATE_LIMIT) || 200, 'Too many requests, please try again later.');

// Strict limit for login/register: 10 attempts / minute per IP (stops brute force)
const authLimiter = make('auth', 60 * 1000, 10, 'Too many login attempts, wait a minute and try again.');

// REKo's AI answers: 5 questions / minute per IP
const rekoLimiter = make('reko', 60 * 1000, 5, 'Too many questions, wait a minute.');

module.exports = { apiLimiter, authLimiter, rekoLimiter };
