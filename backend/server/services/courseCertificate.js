// The certificate for finishing the whole website course: every lab, lesson and investigation.
// Lab progress is reported by the learner's browser, so this one certifies completion, not a supervised exam.
// It is signed and checked like every other certificate and unlocks nothing.
const certModel = require('../models/certificateModel');
const progressModel = require('../models/progressModel');
const labProgress = require('./labProgress');
const signer = require('./certificateSigner');
const { newCertId } = require('./certificateService');
const httpError = require('../utils/httpError');

const COURSE_KEY = 'PRACTICAL_CYBERSECURITY';
const COURSE_NAME = 'Practical Cybersecurity';

async function issue(user, name) {
  const document = await progressModel.find(user.user_id);
  const { labs, lessons, cases, complete } = labProgress.course(document);
  if (!complete) {
    const left = [[labs, 'lab'], [lessons, 'lesson'], [cases, 'investigation']]
      .filter(([part]) => part.missing.length)
      .map(([part, word]) => `${part.missing.length} ${word}${part.missing.length === 1 ? '' : 's'}`);
    throw httpError(400, `The server does not have the whole course from you yet. Still missing: ${left.join(', ')}.`);
  }
  const testedScope = `Completed all ${labs.total} hands-on labs, ${lessons.total} lessons and ${cases.total} investigations: ` +
    'Linux, networking, security operations, penetration testing, web, cloud, malware, digital forensics and cryptography';

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const certId = newCertId();
    const canonical = signer.canonicalize({
      cert_id: certId, platform: 'Vacuum in the Void',
      issued_at: new Date().toISOString(),
      student: { user_id: user.user_id, username: user.username, name },
      course: { key: COURSE_KEY, name: COURSE_NAME },
      tested_scope: testedScope,
      evidence: { labs: labs.total, lessons: lessons.total, investigations: cases.total, lab_xp: labProgress.totals(document).labXp },
    });
    try {
      const row = await certModel.insertOnce({
        id: certId, userId: user.user_id, courseName: COURSE_NAME, testedScope,
        canonicalPayload: canonical, sha256: signer.sha256Hex(canonical), signature: signer.sign(canonical),
      });
      if (!row) throw httpError(409, 'You already hold this certificate');
      return { ...row, verify_path: `/api/verify/${certId}`, qr_path: `/api/certificates/${certId}/qr.svg` };
    } catch (err) {
      if (err.code !== '23505') throw err; // id collision: try another id
    }
  }
  throw httpError(500, 'Could not generate a unique certificate id');
}

module.exports = { issue, COURSE_NAME };
