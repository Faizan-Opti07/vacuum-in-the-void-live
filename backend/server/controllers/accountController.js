// Everything a signed-in learner can change about their own account, plus password recovery.
const bcrypt = require('bcryptjs');
const userModel = require('../models/userModel');
const httpError = require('../utils/httpError');
const { revokeToken } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../utils/token');
const { createCode, hashCode } = require('../services/recoveryCode');
const { sessionsEnded } = require('../services/sessionEvents');
const { isRegionOf } = require('../services/regions');

// Same shape as middleware/validate.js, so the website can show the message beside the right box
const fieldError = (res, field, message) =>
  res.status(400).json({ success: false, message: 'Validation failed', errors: [{ field, message }] });

async function passwordIsRight(userId, password) {
  const hash = await userModel.getPasswordHash(userId);
  if (!hash) throw httpError(401, 'Account no longer exists');
  return bcrypt.compare(password, hash);
}

// POST /api/auth/recover : the code works once; a new one is returned
exports.recover = asyncHandler(async (req, res) => {
  const { email, recovery_code, password } = req.body;
  const passwordHash = await bcrypt.hash(password, 12); // before the check, so a wrong code takes as long as a right one
  const next = createCode();
  const user = await userModel.recover({ email, recoveryHash: hashCode(recovery_code), passwordHash, nextRecoveryHash: next.hash });
  if (!user) throw httpError(401, 'That email and recovery code do not match');
  sessionsEnded(user.user_id);
  res.json({ success: true, data: { user: userModel.toPublic(user), token: signToken(user), recovery_code: next.code } });
});

// POST /api/auth/logout : ends this token only. Changing the password ends every session.
exports.logout = asyncHandler(async (req, res) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  // A token that is already no good needs no entry.
  if (scheme === 'Bearer' && token) await revokeToken(token).catch((err) => { if (err.status !== 401) throw err; });
  res.json({ success: true, data: {} });
});

// PATCH /api/auth/me
exports.update = asyncHandler(async (req, res) => {
  const old = await userModel.findById(req.user.id);
  if (!old) throw httpError(401, 'Account no longer exists');
  const { show_on_leaderboard = old.show_on_leaderboard, country = old.country } = req.body;
  // A new country drops the old region, unless a fitting one came along with it
  const { region = country === old.country ? old.region : null } = req.body;
  if (region !== null && !isRegionOf(country, region)) return fieldError(res, 'region', 'That region is not in your country');
  const user = await userModel.setProfile(req.user.id, { showOnLeaderboard: show_on_leaderboard, country, region });
  if (!user) throw httpError(401, 'Account no longer exists');
  res.json({ success: true, data: user });
});

// POST /api/auth/password : signs out every other device
exports.changePassword = asyncHandler(async (req, res) => {
  const { current_password, password } = req.body;
  if (!(await passwordIsRight(req.user.id, current_password))) return fieldError(res, 'current_password', 'That is not your current password');
  const user = await userModel.setPassword(req.user.id, await bcrypt.hash(password, 12));
  if (!user) throw httpError(401, 'Account no longer exists');
  sessionsEnded(user.user_id);
  return res.json({ success: true, data: { user: userModel.toPublic(user), token: signToken(user) } });
});

// POST /api/auth/recovery-code : replaces the old code
exports.newRecoveryCode = asyncHandler(async (req, res) => {
  if (!(await passwordIsRight(req.user.id, req.body.password))) return fieldError(res, 'password', 'That is not your password');
  const { code, hash } = createCode();
  await userModel.setRecoveryHash(req.user.id, hash);
  return res.json({ success: true, data: { recovery_code: code } });
});

// DELETE /api/auth/me : removes the account and everything it owns (ON DELETE CASCADE)
exports.remove = asyncHandler(async (req, res) => {
  if (!(await passwordIsRight(req.user.id, req.body.password))) return fieldError(res, 'password', 'That is not your password');
  await userModel.remove(req.user.id);
  sessionsEnded(req.user.id);
  return res.json({ success: true, data: {} });
});
