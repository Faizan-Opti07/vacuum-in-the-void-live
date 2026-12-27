const battleModel = require('../models/battleModel');
const { giveUp, replay, sameMove } = require('../services/battle/rules');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');

// POST /api/battles : a finished match against the computer. Matches between two people are saved by the team room itself.
exports.save = asyncHandler(async (req, res) => {
  const { id, side, level, moves, gave_up: gaveUp } = req.body;
  // The browser only sends the moves. Who has won is worked out here.
  const rounds = replay(moves);
  const possible = rounds.length === moves.length && rounds.every(({ red, blue }, i) => sameMove(red, moves[i][0]) && sameMove(blue, moves[i][1]));
  const last = rounds.at(-1).after;
  const battle = gaveUp ? giveUp(last, side) : last;
  if (!possible || !battle.winner) throw httpError(400, 'This match does not follow the rules or is not finished.');
  await battleModel.save({ id, [side]: req.user.id, level, battle, moves });
  res.status(201).json({ success: true, data: { winner: battle.winner, stolen_gb: battle.stolen } });
});

// GET /api/battles : my last matches, with every move, so that they can be watched again
exports.history = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await battleModel.history(req.user.id) });
});
