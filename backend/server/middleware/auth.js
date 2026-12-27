const jwt = require('jsonwebtoken');
const { createHash } = require('node:crypto');
const cache = require('../services/cache');
const userModel = require('../models/userModel');
const httpError = require('../utils/httpError');

// Signed-out tokens are remembered until they would have expired anyway (in Redis, so every copy knows).
const revokedKey = (token) => `revoked:${createHash('sha256').update(token).digest('hex')}`;
async function revokeToken(token) {
  const { expires } = await checkToken(token);
  const seconds = expires ? Math.ceil((expires - Date.now()) / 1000) : 24 * 60 * 60;
  if (seconds > 0) await cache.set(revokedKey(token), true, seconds);
}

// Used by the routes below and by the team rooms (live/). Throws a 401 when the token is not good any more.
async function checkToken(token) {
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    throw httpError(401, err.name === 'TokenExpiredError' ? 'Token expired, please log in again' : 'Invalid token');
  }
  if (await cache.get(revokedKey(token))) throw httpError(401, 'Session ended, please log in again');
  // One primary-key lookup: ends sessions after a password change or account deletion.
  // Tokens made before this check existed have no "ver" and count as version 0.
  const version = await userModel.getTokenVersion(payload.sub);
  if (version === null || version !== (payload.ver ?? 0)) throw httpError(401, 'Session ended, please log in again');
  return { id: payload.sub, role: payload.role, version, expires: payload.exp ? payload.exp * 1000 : null };
}

// Protects a route: requires header  Authorization: Bearer <token>
async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ success: false, message: 'Missing or invalid Authorization header' });
  }
  try {
    const { id, role } = await checkToken(token);
    req.user = { id, role };
    return next();
  } catch (err) {
    if (err.status === 401) return res.status(401).json({ success: false, message: err.message });
    return next(err);
  }
}

// Role check: router.get('/admin', authenticate, requireRole('admin'), handler)
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ success: false, message: 'You do not have permission' });

module.exports = { authenticate, requireRole, checkToken, revokeToken };
