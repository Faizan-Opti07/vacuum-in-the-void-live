const pool = require('../config/db');

async function insert(c) {
  const { rows } = await pool.query(
    `INSERT INTO certificates (certificate_id, user_id, course_name, tested_scope, canonical_payload, sha256_hash, digital_signature)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING certificate_id, course_name, issued_at`,
    [c.id, c.userId, c.courseName, c.testedScope, c.canonicalPayload, c.sha256, c.signature]
  );
  return rows[0];
}

// Saves a certificate unless the learner already holds one for the course. The lock makes two requests at
// the same moment take turns, so a double click cannot make two certificates. Returns null if one exists.
async function insertOnce(c) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`certificate:${c.userId}:${c.courseName}`]);
    const { rows } = await client.query(
      `INSERT INTO certificates (certificate_id, user_id, course_name, tested_scope, canonical_payload, sha256_hash, digital_signature)
       SELECT $1::varchar,$2::uuid,$3::varchar,$4,$5,$6,$7
        WHERE NOT EXISTS (SELECT 1 FROM certificates WHERE user_id = $2::uuid AND course_name = $3::varchar AND is_revoked = FALSE)
       RETURNING certificate_id, course_name, issued_at`,
      [c.id, c.userId, c.courseName, c.testedScope, c.canonicalPayload, c.sha256, c.signature]
    );
    await client.query('COMMIT');
    return rows[0] || null;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function findById(certId) {
  const { rows } = await pool.query('SELECT * FROM certificates WHERE certificate_id = $1', [certId]);
  return rows[0] || null;
}

async function listByUser(userId) {
  const { rows } = await pool.query(
    `SELECT certificate_id, course_name, tested_scope, is_revoked, issued_at
     FROM certificates WHERE user_id = $1 ORDER BY issued_at DESC`, [userId]);
  return rows;
}

async function findActive(userId, courseName) {
  const { rows } = await pool.query(
    'SELECT certificate_id FROM certificates WHERE user_id = $1 AND course_name = $2 AND is_revoked = FALSE LIMIT 1',
    [userId, courseName]);
  return rows[0] || null;
}

async function revoke(certId) {
  const { rowCount } = await pool.query('UPDATE certificates SET is_revoked = TRUE WHERE certificate_id = $1', [certId]);
  return rowCount > 0;
}

// Facts about each of the learner's networks, used to judge the practical assessment
async function networkEvidence(userId) {
  const { rows } = await pool.query(
    `SELECT n.network_id, n.name, n.security_score,
       (SELECT COUNT(*) FROM simulations s WHERE s.network_id = n.network_id AND s.user_id = $1)::int AS simulations,
       (SELECT COUNT(*) FROM firewall_rules r JOIN devices d ON d.device_id = r.device_id WHERE d.network_id = n.network_id)::int AS firewall_rules,
       (SELECT COUNT(*) FROM ports_services p JOIN devices d ON d.device_id = p.device_id WHERE d.network_id = n.network_id AND p.is_vulnerable)::int AS vulnerable_services,
       COALESCE((SELECT array_agg(DISTINCT p.cve_id ORDER BY p.cve_id) FROM ports_services p JOIN devices d ON d.device_id = p.device_id
                 WHERE d.network_id = n.network_id AND p.cve_id IS NOT NULL), '{}') AS cves,
       COALESCE((SELECT array_agg(DISTINCT s.attack_type ORDER BY s.attack_type) FROM simulations s
                 WHERE s.network_id = n.network_id AND s.user_id = $1), '{}') AS attack_types
     FROM networks n
     WHERE n.user_id = $1 AND n.is_template = FALSE
     ORDER BY n.security_score DESC NULLS LAST, n.created_at`,
    [userId]
  );
  return rows;
}

module.exports = { insert, insertOnce, findById, listByUser, findActive, revoke, networkEvidence };
