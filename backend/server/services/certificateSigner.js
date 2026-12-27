// RSA-2048 signing for skill certificates.
// Keys live in server/keys/ (git-ignored). They are generated on first use if missing.
// KEEP the keys folder: certificates signed with a deleted key can no longer be verified.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const KEY_DIR = path.join(__dirname, '..', 'keys');
const PRIVATE = path.join(KEY_DIR, 'private.pem');
const PUBLIC = path.join(KEY_DIR, 'public.pem');
let cached = null;

function loadKeys() {
  if (cached) return cached;
  if (!fs.existsSync(PRIVATE) || !fs.existsSync(PUBLIC)) {
    console.log('[certificates] generating RSA-2048 platform key pair in server/keys/ ...');
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    fs.mkdirSync(KEY_DIR, { recursive: true });
    fs.writeFileSync(PRIVATE, privateKey, { mode: 0o600 });
    fs.writeFileSync(PUBLIC, publicKey);
  }
  cached = { privateKey: fs.readFileSync(PRIVATE, 'utf8'), publicKey: fs.readFileSync(PUBLIC, 'utf8') };
  return cached;
}

// Same data -> same string (keys sorted), so the hash is reproducible by anyone
function canonicalize(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const sha256Hex = (text) => crypto.createHash('sha256').update(text).digest('hex');

function sign(canonicalString) {
  return crypto.sign('sha256', Buffer.from(canonicalString), loadKeys().privateKey).toString('base64'); // RSA-SHA256
}

function verifySignature(canonicalString, signatureB64) {
  try {
    return crypto.verify('sha256', Buffer.from(canonicalString), loadKeys().publicKey, Buffer.from(signatureB64, 'base64'));
  } catch (_) {
    return false;
  }
}

const publicKeyPem = () => loadKeys().publicKey;

module.exports = { canonicalize, sha256Hex, sign, verifySignature, publicKeyPem };
