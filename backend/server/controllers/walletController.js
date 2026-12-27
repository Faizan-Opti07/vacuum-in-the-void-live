const pool = require('../config/db');
const walletService = require('../services/walletService');
const userModel = require('../models/userModel');
const missionService = require('../services/missionService');
const { findCourse } = require('../services/courseCatalog');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

exports.wallet = asyncHandler(async (req, res) => {
  const [user, balance, transactions, daily] = await Promise.all([
    userModel.findById(req.user.id),
    walletService.getBalance(pool, req.user.id),
    walletService.recentTransactions(req.user.id, 20),
    missionService.getDaily(req.user.id),
  ]);
  res.json({ success: true, data: {
    token_balance: balance, lifetime_xp: user.lifetime_xp, unlocked_tier: user.unlocked_tier,
    streak: daily.streak, transactions } });
});

exports.courses = asyncHandler(async (req, res) => {
  const list = await walletService.listCourses(req.user.id);
  res.json({ success: true, count: list.length, data: list });
});

exports.course = asyncHandler(async (req, res) => {
  if (!findCourse(req.params.moduleId)) throw httpError(404, 'Module not found');
  const list = await walletService.listCourses(req.user.id);
  res.json({ success: true, data: list.find((c) => c.module_id === req.params.moduleId.toUpperCase()) });
});

exports.unlock = asyncHandler(async (req, res) => {
  const result = await walletService.unlockCourse(req.user.id, req.params.moduleId);
  res.status(result.charged ? 201 : 200).json({ success: true, data: result });
});
