const pool = require('../config/db');
const networkModel = require('../models/networkModel');
const simulationModel = require('../models/simulationModel');
const { buildGraph } = require('../engine/graphEngine');
const { runScenario } = require('../engine/attackScenarios');
const { analyze, computeScore } = require('../engine/scorer');
const { generateRecommendations } = require('../engine/recommender');
const { applyChanges, compare } = require('./whatIf');
const httpError = require('../utils/httpError');

const MOVABLE = ['SECURE', 'PROBED', 'BLOCKED']; // COMPROMISED / PIVOT stay until remediated

// Runs an attack on the live topology and SAVES it (simulation + timeline + device states + score)
async function runAndSave(userId, networkId, { attack_type, attacker_device_id, target_device_id, params }) {
  const topology = await networkModel.loadTopology(networkId);
  const graph = buildGraph(topology);
  if (!graph.devices.has(attacker_device_id) || !graph.devices.has(target_device_id)) {
    throw httpError(404, 'Device not found in this network');
  }
  const result = runScenario(attack_type, graph, attacker_device_id, target_device_id, params);
  const analysis = analyze(topology);
  const score = computeScore(analysis);
  const recommendations = generateRecommendations(analysis);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const run = await simulationModel.insertRun(client, {
      networkId, userId, attackerId: attacker_device_id, targetId: target_device_id, attackType: attack_type,
      reachability: result.reachability_passed, vulnerability: result.vulnerability_matched,
      exploit: result.exploit_succeeded, finalResult: result.final_result, params, score: score.score,
    });
    await simulationModel.insertSteps(client, run.simulation_id, result.steps);

    // Device state machine: SECURE -> PROBED / BLOCKED -> COMPROMISED -> PIVOT
    const target = graph.devices.get(target_device_id);
    const source = graph.devices.get(attacker_device_id);
    let newTargetStatus = null;
    if (result.final_result === 'COMPROMISED') newTargetStatus = 'COMPROMISED';
    else if (MOVABLE.includes(target.security_status)) newTargetStatus = result.final_result === 'BLOCKED' ? 'BLOCKED' : 'PROBED';
    if (newTargetStatus && newTargetStatus !== target.security_status) {
      await simulationModel.setDeviceStatus(client, target_device_id, newTargetStatus);
    }
    if (attack_type === 'LATERAL_MOVE' && result.final_result === 'COMPROMISED') {
      await simulationModel.setDeviceStatus(client, source.device_id, 'PIVOT');
    }
    await simulationModel.setNetworkScore(client, networkId, score.score);
    await client.query('COMMIT');

    return {
      simulation_id: run.simulation_id, created_at: run.created_at, network_id: networkId, ...result,
      target_status_after: newTargetStatus || target.security_status,
      security_score: { score: score.score, grade: score.grade, deductions: score.deductions },
      recommendations: recommendations.slice(0, 5),
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getDetail(simulationId, userId) {
  const sim = await simulationModel.getById(simulationId, userId);
  if (!sim) throw httpError(404, 'Simulation not found');
  const steps = await simulationModel.getSteps(simulationId);
  return {
    simulation_id: sim.simulation_id, network_id: sim.network_id, network_name: sim.network_name,
    attack_type: sim.attack_type, attack_params: sim.attack_params, final_result: sim.final_result,
    stages: { reachability_passed: sim.reachability_passed, vulnerability_matched: sim.vulnerability_matched, exploit_succeeded: sim.exploit_succeeded },
    attacker: { device_id: sim.attacker_device_id, device_name: sim.attacker_name, ip_address: sim.attacker_ip },
    target: { device_id: sim.target_device_id, device_name: sim.target_name, ip_address: sim.target_ip },
    security_score: sim.security_score, created_at: sim.created_at, steps,
  };
}

// Re-runs a saved simulation against the CURRENT topology (optionally with virtual changes) and compares
async function whatIf(simulationId, userId, changes) {
  const sim = await getDetail(simulationId, userId);
  const topology = await networkModel.loadTopology(sim.network_id);
  const hasChanges = Boolean(changes) && Object.values(changes).some((v) => Array.isArray(v) && v.length);
  const { topology: modified, applied } = applyChanges(topology, changes);

  if (sim.attack_type === 'LATERAL_MOVE') { // the baseline pivot was compromised by definition
    const src = modified.devices.find((d) => d.device_id === sim.attacker.device_id);
    if (src) src.security_status = 'COMPROMISED';
  }
  const graph = buildGraph(modified);
  const result = runScenario(sim.attack_type, graph, sim.attacker.device_id, sim.target.device_id, sim.attack_params);
  const score = computeScore(analyze(modified));

  const before = { source: 'saved simulation', created_at: sim.created_at, final_result: sim.final_result,
    stages: sim.stages, security_score: sim.security_score, steps: sim.steps };
  const after = { source: hasChanges ? 'current topology + virtual changes (not saved)' : 'current topology',
    final_result: result.final_result, stages: result.stages, security_score: score.score, grade: score.grade,
    blocked_at: result.blocked_at, path: result.path, via_alternate: result.via_alternate || false, steps: result.steps };
  return {
    simulation_id: sim.simulation_id, attack_type: sim.attack_type, attacker: sim.attacker, target: sim.target,
    mode: hasChanges ? 'virtual' : 'live', changes_applied: applied, before, after,
    comparison: compare(before, after),
  };
}

module.exports = { runAndSave, getDetail, whatIf };
