const bcrypt = require('bcryptjs');
const userModel = require('../models/userModel');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const bloom = require('../services/bloomFilter');
const { signToken } = require('../utils/token');
const { createCode } = require('../services/recoveryCode');
const { emailProblem } = require('../services/emailCheck');

exports.register = asyncHandler(async (req, res) => {
  const { username, email, password, timezone_offset } = req.body;

  const problem = await emailProblem(email);
  if (problem) throw httpError(400, problem);
  if (await userModel.findByEmail(email)) throw httpError(409, 'Email already registered');
  if (await userModel.findByUsername(username)) throw httpError(409, 'Username already taken');

  const passwordHash = await bcrypt.hash(password, 12); // work factor 12 (per design doc)
  const recovery = createCode(); // shown once, only its hash is stored
  const user = await userModel.createWithStarterGrant({
    username,
    email,
    passwordHash,
    timezoneOffset: timezone_offset ?? 0,
    recoveryHash: recovery.hash,
  });

  await bloom.addUser(username, email); // keep the availability filter up to date

  res.status(201).json({
    success: true,
    message: 'Account created. 1000 starter tokens granted.',
    data: { user, token: signToken(user), recovery_code: recovery.code },
  });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const row = await userModel.findByEmail(email);

  // Same message for wrong email / wrong password (don't leak which one)
  if (!row || !(await bcrypt.compare(password, row.password_hash))) {
    throw httpError(401, 'Invalid email or password');
  }
  res.json({ success: true, data: { user: userModel.toPublic(row), token: signToken(row) } });
});

exports.me = asyncHandler(async (req, res) => {
  const user = await userModel.findById(req.user.id);
  if (!user) throw httpError(404, 'User not found');
  const token_balance = await userModel.getTokenBalance(user.user_id);
  res.json({ success: true, data: { ...user, token_balance } });
});
