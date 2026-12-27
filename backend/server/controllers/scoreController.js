const networkModel = require('../models/networkModel');
const scoreModel = require('../models/scoreModel');
const { getOwnedNetwork } = require('../utils/ownership');
const { analyze, computeScore } = require('../engine/scorer');
const { generateRecommendations } = require('../engine/recommender');
const asyncHandler = require('../utils/asyncHandler');

async function run(networkId) {
  const topology = await networkModel.loadTopology(networkId);
  const analysis = analyze(topology);
  return { analysis, score: computeScore(analysis), recommendations: generateRecommendations(analysis) };
}

// POST /api/networks/:networkId/security-score  -> calculates, SAVES it on the network, returns details + advice
exports.calculate = asyncHandler(async (req, res) => {
  const network = await getOwnedNetwork(req.params.networkId, req.user.id);
  const { score, recommendations } = await run(network.network_id);
  await scoreModel.saveScore(network.network_id, score.score);
  res.json({ success: true, data: { network_id: network.network_id, ...score, recommendations } });
});

// GET /api/networks/:networkId/recommendations  -> advice only, nothing saved
exports.recommendations = asyncHandler(async (req, res) => {
  const network = await getOwnedNetwork(req.params.networkId, req.user.id);
  const { score, recommendations } = await run(network.network_id);
  res.json({ success: true, count: recommendations.length, current_score: score.score, data: recommendations });
});
