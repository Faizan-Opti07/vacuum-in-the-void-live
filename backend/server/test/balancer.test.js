// The load balancer, with small stand-ins for the server copies. Needs no database.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createBalancer } = require('../scripts/balancer');

const open = [];
const listen = (server) => new Promise((done) => { open.push(server); server.listen(0, '127.0.0.1', () => done(server.address().port)); });
after(() => open.forEach((server) => { server.closeAllConnections(); server.close(); }));

async function copy(name, seen, answer) {
  return listen(http.createServer((req, res) => {
    let body = '';
    req.on('data', (part) => { body += part; });
    req.on('end', () => {
      seen.push({ name, url: req.url, method: req.method, body, from: req.headers['x-forwarded-for'] });
      if (answer) answer(req, res); else res.end(name);
    });
  }));
}
const deadPort = async () => { const server = http.createServer(); const port = await listen(server); await new Promise((done) => { server.close(done); }); return port; };
const ask = async (port, path = '/api/x', init = {}) => { const res = await fetch(`http://127.0.0.1:${port}${path}`, init); return { status: res.status, text: await res.text() }; };

test('requests go round, bodies arrive, and team rooms stay on the first copy', async () => {
  const seen = [];
  const port = await listen(createBalancer([await copy('a', seen), await copy('b', seen), await copy('c', seen)]));
  const names = [];
  for (let i = 0; i < 6; i += 1) names.push((await ask(port)).text);
  assert.deepEqual(names, ['a', 'b', 'c', 'a', 'b', 'c']);
  for (let i = 0; i < 3; i += 1) assert.equal((await ask(port, '/api/live/?transport=polling')).text, 'a');
  await ask(port, '/api/x', { method: 'POST', body: 'سلام', headers: { 'x-forwarded-for': '1.2.3.4' } });
  const last = seen.at(-1);
  assert.equal(last.body, 'سلام');
  assert.match(last.from, /^1\.2\.3\.4, .*127\.0\.0\.1$/, 'the real address comes last, so nobody can pretend to be somebody else');
  assert.equal((await ask(port, '/api/x', { method: 'POST', body: 'x'.repeat(1024 * 1024 + 1) })).status, 413);
});

test('a visitor who leaves early does not make a copy look broken', async () => {
  const seen = [];
  const slow = (name) => copy(name, seen, (req, res) => { if (req.url === '/api/slow') setTimeout(() => res.end(name), 400); else res.end(name); });
  const port = await listen(createBalancer([await slow('a'), await slow('b')]));
  await assert.rejects(ask(port, '/api/slow', { signal: AbortSignal.timeout(60) }));
  const names = [];
  for (let i = 0; i < 4; i += 1) names.push((await ask(port)).text);
  assert.deepEqual(names.sort(), ['a', 'a', 'b', 'b']);
});

test('a copy that is gone is skipped, and nothing is sent twice', async () => {
  const seen = [];
  const breaks = (req, res) => res.socket.destroy(); // takes the request, then falls over
  const port = await listen(createBalancer([await deadPort(), await copy('good', seen)]));
  for (let i = 0; i < 4; i += 1) assert.equal((await ask(port, '/api/x', { method: 'POST', body: 'save' })).text, 'good');
  assert.equal(seen.length, 4);

  const shared = [];
  const three = createBalancer([await copy('a', shared), await deadPort(), await copy('c', shared)]);
  const front = await listen(three);
  for (let i = 0; i < 13; i += 1) await ask(front);
  const share = shared.filter((item) => item.name === 'a').length;
  assert.ok(share === 6 || share === 7, `the working copies share evenly, not ${share} of 13`);

  const broken = [];
  const risky = await listen(createBalancer([await copy('bad', broken, breaks), await copy('good', broken)]));
  assert.equal((await ask(risky, '/api/x', { method: 'POST', body: 'pay' })).status, 502, 'it may have been saved already');
  assert.equal(broken.length, 1);
  assert.equal((await ask(await listen(createBalancer([await copy('bad', broken, breaks), await copy('good', broken)])))).text, 'good', 'reading again is harmless');
  assert.equal((await ask(await listen(createBalancer([await deadPort()])))).status, 502);
});
