const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');

// "ver" must match users.token_version; raising that number ends every session of the account.
const signToken = (user) =>
  jwt.sign({ sub: user.user_id, role: user.role, ver: user.token_version ?? 0 }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    jwtid: randomUUID(), // two sign-ins in the same second still get two tokens, so signing out ends only one
  });

module.exports = { signToken };
