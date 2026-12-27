// IPv4 / CIDR helpers (no external library needed)
const httpError = require('./httpError');

function parseIPv4(str) {
  if (typeof str !== 'string') return null;
  const m = str.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  if (p.some((n) => n > 255)) return null;
  return ((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0;
}

const intToIp = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
const maskInt = (prefix) => (prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0);

// Accepts "10.0.0.0/24", "10.0.0.5" (=/32), "ANY" or "*" (=0.0.0.0/0). Returns null if invalid.
function parseCidr(input) {
  if (typeof input !== 'string') return null;
  const s = input.trim();
  if (s.toLowerCase() === 'any' || s === '*') return { network: 0, prefix: 0, cidr: '0.0.0.0/0' };
  let ip = s;
  let prefix = 32;
  if (s.includes('/')) {
    const [a, b] = s.split('/');
    if (!/^\d{1,2}$/.test(b)) return null;
    ip = a;
    prefix = Number(b);
  }
  const n = parseIPv4(ip);
  if (n === null || prefix < 0 || prefix > 32) return null;
  const network = (n & maskInt(prefix)) >>> 0;
  return { network, prefix, cidr: `${intToIp(network)}/${prefix}` };
}

const ipInCidr = (ipInt, c) => ((ipInt & maskInt(c.prefix)) >>> 0) === c.network;
const cidrContains = (outer, inner) =>
  outer.prefix <= inner.prefix && ((inner.network & maskInt(outer.prefix)) >>> 0) === outer.network;

// Device subnet: from the device IP + prefix (24, "24" or "/24") -> network CIDR like 10.0.0.0/24
function normalizeSubnet(ip, input) {
  const ipInt = parseIPv4(ip);
  if (ipInt === null) throw httpError(400, 'Invalid IPv4 address');
  let prefix;
  if (typeof input === 'number') prefix = input;
  else {
    const s = String(input).trim();
    prefix = Number(s.includes('/') ? s.split('/')[1] : s);
  }
  if (!Number.isInteger(prefix) || prefix < 1 || prefix > 32) {
    throw httpError(400, 'Subnet prefix must be between 1 and 32 (e.g. 24 or /24)');
  }
  const network = (ipInt & maskInt(prefix)) >>> 0;
  return `${intToIp(network)}/${prefix}`;
}

const prefixOf = (cidrStr) => Number(String(cidrStr).split('/')[1]);

module.exports = { parseIPv4, intToIp, parseCidr, ipInCidr, cidrContains, normalizeSubnet, prefixOf };
