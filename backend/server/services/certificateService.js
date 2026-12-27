const crypto = require('crypto');
const certModel = require('../models/certificateModel');
const signer = require('./certificateSigner');
const httpError = require('../utils/httpError');

const COURSE_KEY = 'NETWORK_DEFENSE';
const COURSE_NAME = 'Network Defense & Attack Path Analysis';
const PASS_SCORE = 85; // practical assessment threshold (US-21)

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alike characters (0/O, 1/I)
function newCertId() {
  const bytes = crypto.randomBytes(6);
  return `VV-${new Date().getFullYear()}-${[...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('')}`;
}

function requirementsFor(n) {
  return [
    { id: 'score', met: (n.security_score ?? 0) >= PASS_SCORE, detail: `Network security score ${n.security_score ?? 'not calculated'} (needs ${PASS_SCORE}+)` },
    { id: 'firewall', met: n.firewall_rules >= 2, detail: `${n.firewall_rules} firewall rule(s) (needs 2+)` },
    { id: 'attack_surface', met: n.vulnerable_services >= 2, detail: `${n.vulnerable_services} vulnerable service(s) modelled (needs 2+)` },
    { id: 'simulations', met: n.simulations >= 3, detail: `${n.simulations} saved simulation(s) (needs 3+)` },
  ];
}

// Picks the best network that meets every requirement; otherwise shows what the best attempt is missing
async function evaluateEligibility(userId) {
  const networks = await certModel.networkEvidence(userId);
  if (!networks.length) {
    return { eligible: false, pass_score: PASS_SCORE, course_name: COURSE_NAME, network: null, requirements: [],
      message: 'Build a network, run attack simulations and improve its security score first.' };
  }
  const evaluated = networks.map((n) => ({ n, reqs: requirementsFor(n) }));
  const winner = evaluated.find((e) => e.reqs.every((r) => r.met));
  const pick = winner || evaluated.reduce((best, e) => (e.reqs.filter((r) => r.met).length > best.reqs.filter((r) => r.met).length ? e : best), evaluated[0]);
  return {
    eligible: Boolean(winner), pass_score: PASS_SCORE, course_name: COURSE_NAME,
    network: { network_id: pick.n.network_id, name: pick.n.name, security_score: pick.n.security_score },
    requirements: pick.reqs, evidence: pick.n,
  };
}

async function issue(user) {
  const elig = await evaluateEligibility(user.user_id);
  if (!elig.eligible) {
    const missing = elig.requirements.filter((r) => !r.met).map((r) => r.detail).join('; ');
    const err = httpError(400, `Not eligible yet: ${missing || elig.message}`);
    err.requirements = elig.requirements;
    throw err;
  }
  const existing = await certModel.findActive(user.user_id, COURSE_NAME);
  if (existing) throw httpError(409, `You already hold certificate ${existing.certificate_id} for this course`);

  const ev = elig.evidence;
  const testedScope = `Firewall policy design (${ev.firewall_rules} rules), 3-stage attack path simulation (${ev.simulations} runs: ${ev.attack_types.join(', ')}), ` +
    `vulnerability exposure analysis (${ev.cves.join(', ') || 'no CVE ids'}), balanced security/availability scoring`;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const certId = newCertId();
    const payload = {
      cert_id: certId, platform: 'Vacuum in the Void',
      issued_at: new Date().toISOString(),
      student: { user_id: user.user_id, username: user.username },
      course: { key: COURSE_KEY, name: COURSE_NAME },
      practical_score: ev.security_score,
      tested_scope: testedScope,
      evidence: { network: ev.name, simulations_run: ev.simulations, attack_types: ev.attack_types,
        cves_tested: ev.cves, firewall_rules: ev.firewall_rules, vulnerable_services: ev.vulnerable_services },
    };
    const canonical = signer.canonicalize(payload);
    try {
      const row = await certModel.insert({
        id: certId, userId: user.user_id, courseName: COURSE_NAME, testedScope,
        canonicalPayload: canonical, sha256: signer.sha256Hex(canonical), signature: signer.sign(canonical),
      });
      return { certificate_id: row.certificate_id, course_name: row.course_name, issued_at: row.issued_at,
        practical_score: ev.security_score, verify_path: `/api/verify/${certId}`, qr_path: `/api/certificates/${certId}/qr.png` };
    } catch (err) {
      if (err.code !== '23505') throw err; // id collision: try another id
    }
  }
  throw httpError(500, 'Could not generate a unique certificate id');
}

// Public verification: recompute hash, check the RSA signature, check revocation
async function verify(certId) {
  const c = await certModel.findById(certId);
  if (!c) return null;
  const hashMatches = signer.sha256Hex(c.canonical_payload) === c.sha256_hash;
  const signatureValid = signer.verifySignature(c.canonical_payload, c.digital_signature);
  const status = !hashMatches || !signatureValid ? 'TAMPERED' : c.is_revoked ? 'REVOKED' : 'VALID';
  let payload = null;
  try { payload = JSON.parse(c.canonical_payload); } catch (_) { /* tampered text */ }
  return {
    certificate_id: c.certificate_id, status, valid: status === 'VALID',
    checks: { hash_matches: hashMatches, signature_valid: signatureValid, revoked: c.is_revoked },
    certificate: payload && {
      student: payload.student.username, name: payload.student.name, course: payload.course.name, practical_score: payload.practical_score,
      tested_scope: payload.tested_scope, evidence: payload.evidence, issued_at: payload.issued_at,
    },
    algorithm: 'RSA-2048 / SHA-256', sha256: c.sha256_hash, signature: c.digital_signature,
    canonical_payload: c.canonical_payload, verified_at: new Date().toISOString(),
  };
}

module.exports = { newCertId, evaluateEligibility, issue, verify, PASS_SCORE, COURSE_NAME };
