// Shows that JWT, Bloom filter, load balancer, Redis and rate limiter really work, on the running server.
//   npm run proof                              the server on PORT
//   npm run proof -- http://localhost:8080     another address, for example Nginx
// It makes one test account and deletes it again. Afterwards sign-in is blocked for up to a minute on this computer: that is the rate limiter.
require('dotenv').config({ quiet: true });
const { randomBytes } = require('crypto');

const base = (process.argv[2] || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
let failed = 0;
const line = (ok, what, detail) => { if (ok === false) failed += 1; console.log(`  ${ok === null ? 'INFO' : ok ? 'PASS' : 'FAIL'}  ${what}${detail ? `  (${detail})` : ''}`); };
async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method, headers: { 'content-type': 'application/json', connection: 'close', ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body),
  });
  return { status: res.status, by: res.headers.get('x-served-by'), json: await res.json().catch(() => ({})) };
}
const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

(async () => {
  const health = await call('GET', '/health');
  if (health.status !== 200) throw new Error(`The server says: ${health.json.message || health.status}`);
  const shared = health.json.cache === 'redis';
  const name = `proof_${randomBytes(5).toString('hex')}`;
  const password = `${randomBytes(12).toString('hex')}Aa1@`;

  console.log('\n1. Bloom filter');
  const free = (await call('GET', `/auth/check-availability?username=${name}`)).json;
  line(free.data.username.available && !free.data.username.checked_database, 'A new name is answered without asking PostgreSQL', `${free.bloom.bits} bits, ${free.bloom.hash_functions} hashes, kept in ${free.bloom.backend}`);
  const made = await call('POST', '/auth/register', { body: { username: name, email: `${name}@vitv.test`, password } });
  if (made.status !== 201) throw new Error(`No test account: ${made.json.message}`);
  let { token } = made.json.data;
  try {
    const answers = [];
    for (let i = 0; i < 6; i += 1) answers.push(await call('GET', `/auth/check-availability?username=${name}`));
    line(answers.every((a) => a.json.data.username.available === false), 'After signing up the name is taken', `asked ${new Set(answers.map((a) => a.by)).size} server copies`);

    console.log('\n2. JWT');
    line((await call('GET', '/auth/me', { token })).status === 200, 'A signed token is accepted');
    line((await call('GET', '/auth/me')).status === 401, 'Without a token: refused');
    const [head, body, signature] = token.split('.');
    const forged = part({ ...JSON.parse(Buffer.from(body, 'base64url')), role: 'admin' });
    line((await call('GET', '/auth/me', { token: `${head}.${forged}.${signature}` })).status === 401, 'Token changed to "admin": refused');
    line((await call('GET', '/auth/me', { token: `${part({ alg: 'none', typ: 'JWT' })}.${forged}.` })).status === 401, 'Token without a signature: refused');
    const next = `${password}2`;
    const changed = await call('POST', '/auth/password', { token, body: { current_password: password, password: next } });
    line((await call('GET', '/auth/me', { token })).status === 401, 'After a new password the old token has ended');
    token = changed.json.data.token;

    console.log('\n3. Load balancer');
    const count = {};
    for (let i = 0; i < 12; i += 1) { const { by } = await call('GET', '/health'); count[by] = (count[by] || 0) + 1; }
    const copies = Object.keys(count).length;
    line(copies > 1 ? true : null, copies > 1 ? '12 requests were shared' : 'Only one server is running. Start several with: npm run dev:balanced', Object.entries(count).map(([by, n]) => `${by}: ${n}`).join(', '));

    console.log('\n4. Redis');
    line(shared ? true : null, shared ? 'Connected' : 'Not connected, the memory of the server is used. Start it with: npm run redis');

    const gone = await call('DELETE', '/auth/me', { token, body: { password: next } });
    line(gone.status === 200, 'Test account deleted');
    token = null;

    console.log('\n5. Rate limiter');
    let tries = 0; let status = 0; const by = new Set();
    while (tries < 10 * Math.max(1, copies) + 5 && status !== 429) { const res = await call('POST', '/auth/login', { body: { email: `${name}@vitv.test`, password: 'wrong' } }); status = res.status; by.add(res.by); tries += 1; }
    line(status === 429 && (!shared || tries <= 10), `Guessing passwords is stopped at try ${tries}`, shared ? `one count in Redis for ${copies} server ${copies === 1 ? 'copy' : 'copies'}` : 'every server copy counts for itself');
  } finally {
    if (token) console.log(`  The test account ${name} is still there. You can delete it in pgAdmin (table users).`);
  }
  console.log(failed ? `\n${failed} FAILED\n` : '\nEverything works.\n');
  process.exitCode = failed ? 1 : 0;
})().catch((err) => { console.error(err.cause?.code === 'ECONNREFUSED' ? `Nothing answers on ${base}. Start the server first.` : err.message); process.exitCode = 1; });
