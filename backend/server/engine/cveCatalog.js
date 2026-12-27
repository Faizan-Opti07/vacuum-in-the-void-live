// Small built-in CVE knowledge base used by Stage 2 (applicability) and Stage 3 (preconditions).
// requires.authentication: 'none' | 'valid_credentials'
// requires.outbound_port : the target must be able to open an outbound TCP connection to the attacker on this port

const CATALOG = {
  'CVE-2021-44228': { name: 'Log4Shell (Log4j RCE)', cvss: 10.0, range: { lt: '2.15.0' }, fixed: '2.17.1',
    requires: { authentication: 'none', outbound_port: 1389 } },
  'CVE-2021-41773': { name: 'Apache HTTP Server path traversal', cvss: 7.5, versions: ['2.4.49'], fixed: '2.4.51',
    requires: { authentication: 'none' } },
  'CVE-2021-42013': { name: 'Apache HTTP Server RCE', cvss: 9.8, versions: ['2.4.49', '2.4.50'], fixed: '2.4.51',
    requires: { authentication: 'none' } },
  'CVE-2017-0144': { name: 'EternalBlue (SMBv1 RCE)', cvss: 8.1, range: { lt: '2.0' }, fixed: 'SMBv2 or later (disable SMBv1)',
    requires: { authentication: 'none' } },
  'CVE-2014-0160': { name: 'Heartbleed (OpenSSL)', cvss: 7.5,
    versions: ['1.0.1', '1.0.1a', '1.0.1b', '1.0.1c', '1.0.1d', '1.0.1e', '1.0.1f'], fixed: '1.0.1g',
    requires: { authentication: 'none' } },
  'CVE-2019-0708': { name: 'BlueKeep (RDP RCE)', cvss: 9.8, range: { lt: '10.0' }, fixed: 'Install Microsoft patch KB4499175',
    requires: { authentication: 'none' } },
  'CVE-2018-15473': { name: 'OpenSSH user enumeration', cvss: 5.3, range: { lt: '7.7' }, fixed: '7.7',
    requires: { authentication: 'none' } },
  'CVE-2022-22965': { name: 'Spring4Shell', cvss: 9.8, range: { gte: '5.3.0', lt: '5.3.18' }, fixed: '5.3.18',
    requires: { authentication: 'none' } },
  'CVE-2020-1938': { name: 'Ghostcat (Apache Tomcat AJP)', cvss: 9.8, range: { lt: '9.0.31' }, fixed: '9.0.31',
    requires: { authentication: 'none' } },
  'CVE-2016-5195': { name: 'Dirty COW (Linux privilege escalation)', cvss: 7.8, range: { lt: '4.8.3' }, fixed: '4.8.3',
    requires: { authentication: 'valid_credentials' } },
};

const toNums = (v) => String(v).split(/[.\-]/).map((p) => parseInt(p, 10)).map((n) => (Number.isNaN(n) ? 0 : n));

function compareVersions(a, b) {
  const x = toNums(a);
  const y = toNums(b);
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
    const diff = (x[i] || 0) - (y[i] || 0);
    if (diff) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function isAffected(entry, version) {
  const v = String(version);
  if (entry.versions) return entry.versions.includes(v);
  if (entry.range) {
    const { gte, lt } = entry.range;
    if (gte && compareVersions(v, gte) < 0) return false;
    if (lt && compareVersions(v, lt) >= 0) return false;
  }
  return true;
}

function lookupCve(id) {
  if (!id) return null;
  const key = String(id).toUpperCase();
  return CATALOG[key] ? { id: key, ...CATALOG[key] } : null;
}

module.exports = { lookupCve, isAffected, compareVersions };
