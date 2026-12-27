// Constellation: verified experts and the live sessions they plan. The live part itself is in live/stages.js.
const expertModel = require('../models/expertModel');
const safetyModel = require('../models/safetyModel');
const { checkToken } = require('../middleware/auth');
const { expertStopped } = require('../services/expertEvents');
const httpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
exports.checkId = (req, res, next, id) => next(ID.test(id) ? undefined : httpError(404, 'This was not found'));

exports.checkVersion = (req, res, next, version) => next(/^\d{1,9}$/.test(version) ? undefined : httpError(404, 'This was not found'));

exports.list = asyncHandler(async (req, res) => res.json({ success: true, data: await expertModel.listVerified() }));

exports.own = asyncHandler(async (req, res) => res.json({ success: true, data: { expert: await expertModel.findOwn(req.user.id) } }));

exports.save = asyncHandler(async (req, res) => {
  const expert = await expertModel.save(req.user.id, req.body);
  if (expert.status !== 'verified') expertStopped(req.user.id);
  res.json({ success: true, data: { expert } });
});

exports.remove = asyncHandler(async (req, res) => {
  if (!(await expertModel.remove(req.user.id))) throw httpError(404, 'You have no expert profile');
  expertStopped(req.user.id);
  res.json({ success: true, data: {} });
});

exports.requests = asyncHandler(async (req, res) => res.json({ success: true, data: await expertModel.listForReview() }));

exports.review = asyncHandler(async (req, res) => {
  if (req.params.expertId === req.user.id) throw httpError(403, 'Another admin has to check your own profile');
  const done = await expertModel.review(req.params.expertId, req.user.id, { ...req.body, version: Number(req.params.version) });
  if (!done) throw httpError(409, 'This profile was changed in the meantime. Load the page again.');
  if (done.status !== 'verified') expertStopped(done.id);
  res.json({ success: true, data: done });
});

// Public, but a signed-in visitor also sees which seats are their own.
exports.sessions = asyncHandler(async (req, res) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  const user = scheme === 'Bearer' && token ? await checkToken(token).catch((err) => { if (err.status === 401) return null; throw err; }) : null;
  res.json({ success: true, data: await expertModel.listSessions(user?.id) });
});

exports.createSession = asyncHandler(async (req, res) => {
  if (!(await expertModel.isVerified(req.user.id))) throw httpError(403, 'Only verified experts can plan a live session');
  const made = await expertModel.createSession(req.user.id, req.body);
  if (!made) throw httpError(409, 'You have 10 planned sessions. Cancel one first.');
  res.status(201).json({ success: true, data: made });
});

exports.cancelSession = asyncHandler(async (req, res) => {
  if (!(await expertModel.cancelSession(req.params.sessionId, req.user.id))) throw httpError(404, 'This planned session was not found');
  res.json({ success: true, data: {} });
});

exports.takeSeat = asyncHandler(async (req, res) => {
  const session = await expertModel.findSession(req.params.sessionId);
  // The same words when somebody was blocked, so nobody learns that they were
  if (!session?.open || await safetyModel.isBlocked(session.expert.id, req.user.id)) throw httpError(404, 'This session is over or was cancelled');
  if (session.expert.id === req.user.id) throw httpError(400, 'This is your own session');
  const result = await expertModel.takeSeat(req.params.sessionId, req.user.id);
  if (result === 'gone') throw httpError(404, 'This session is over or was cancelled');
  if (result === 'full') throw httpError(409, 'All seats are taken');
  res.json({ success: true, data: {} });
});

exports.giveSeat = asyncHandler(async (req, res) => { await expertModel.giveSeat(req.params.sessionId, req.user.id); res.json({ success: true, data: {} }); });
