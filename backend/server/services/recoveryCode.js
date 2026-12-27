// Recovery codes: 20 random characters (about 98 bits), shown once and stored only as a SHA-256 hash.
// They replace "forgot password" emails, so the project needs no mail server.
const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // no 0/O, 1/I/L or U: hard to misread
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const hashCode = (code) => sha256(code.toUpperCase().replace(/[^A-Z0-9]/g, ''));

function createCode() {
  const letters = Array.from({ length: 20 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  return { code: letters.match(/.{5}/g).join('-'), hash: sha256(letters) };
}

module.exports = { createCode, hashCode };
