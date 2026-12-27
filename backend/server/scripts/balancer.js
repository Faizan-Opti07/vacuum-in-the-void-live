// A small load balancer in plain Node, so that nothing has to be installed. deploy/nginx.conf does the same with Nginx, for a real server.
//   - Round robin: every request goes to the next copy.
//   - A copy that does not answer is skipped for 10 seconds, and the request goes to another one.
//   - Team rooms and calls (/api/live) always go to the first copy, because a room lives in the memory of one copy.
const http = require('http');

const SKIP_MS = 10000;
const LARGEST_BODY = 1024 * 1024; // the same as express.json in app.js
const isLive = (url) => /^\/api\/live(\/|\?|$)/.test(url);

function createBalancer(ports) {
  const copies = ports.map((port) => ({ port, skipUntil: 0 }));
  let turn = 0;

  /** All copies, starting with the one whose turn it is. Copies that failed lately come last. */
  function order() {
    const now = Date.now();
    const up = copies.filter((copy) => copy.skipUntil <= now);
    const from = up.length ? turn % up.length : 0; // only the working copies take turns, so they share the work evenly
    turn += 1;
    return [...up.slice(from), ...up.slice(0, from), ...copies.filter((copy) => copy.skipUntil > now)];
  }

  /** The last address in X-Forwarded-For is the one we saw ourselves. The server only trusts that one (trust proxy = 1). */
  const headersFor = (req) => ({
    ...req.headers,
    'x-forwarded-for': [req.headers['x-forwarded-for'], req.socket.remoteAddress].filter(Boolean).join(', '),
  });

  function forward(req, res, body, list) {
    const [copy, ...others] = list;
    let left = false; // the visitor closed the page: that says nothing about the copy
    const fail = () => {
      if (res.headersSent) { res.destroy(); return; }
      res.writeHead(502, { 'content-type': 'application/json' }).end('{"success":false,"message":"No server copy is answering"}');
    };
    const out = http.request({ host: '127.0.0.1', port: copy.port, method: req.method, path: req.url, headers: headersFor(req) }, (answer) => {
      copy.skipUntil = 0;
      res.writeHead(answer.statusCode, answer.headers);
      answer.on('error', fail);
      answer.pipe(res);
    });
    out.on('error', (err) => {
      if (left) return;
      copy.skipUntil = Date.now() + SKIP_MS;
      // Nothing may be saved twice: a change is only sent again when the copy never got it.
      const again = err.code === 'ECONNREFUSED' || req.method === 'GET' || req.method === 'HEAD';
      if (others.length && again && !res.headersSent) forward(req, res, body, others);
      else fail();
    });
    res.on('close', () => { if (!res.writableEnded) { left = true; out.destroy(); } });
    out.end(body);
  }

  const server = http.createServer((req, res) => {
    const parts = [];
    let size = 0;
    req.on('data', (part) => {
      size += part.length;
      if (size <= LARGEST_BODY) parts.push(part);
      else if (!res.headersSent) {
        res.writeHead(413, { 'content-type': 'application/json', connection: 'close' }).end('{"success":false,"message":"That is too large"}');
      }
    });
    req.on('error', () => {});
    req.on('end', () => { if (size <= LARGEST_BODY) forward(req, res, Buffer.concat(parts), isLive(req.url) ? [copies[0]] : order()); });
  });

  // WebSocket: connect both sides and let the bytes run
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    if (!isLive(req.url)) { socket.destroy(); return; }
    const out = http.request({ host: '127.0.0.1', port: copies[0].port, method: req.method, path: req.url, headers: headersFor(req) });
    out.on('upgrade', (answer, inner, first) => {
      const lines = [`HTTP/1.1 ${answer.statusCode} ${answer.statusMessage}`];
      for (let i = 0; i < answer.rawHeaders.length; i += 2) lines.push(`${answer.rawHeaders[i]}: ${answer.rawHeaders[i + 1]}`);
      socket.write(`${lines.join('\r\n')}\r\n\r\n`);
      if (first.length) socket.write(first);
      if (head.length) inner.write(head);
      inner.on('error', () => socket.destroy());
      inner.on('close', () => socket.destroy());
      socket.on('close', () => inner.destroy());
      inner.pipe(socket).pipe(inner);
    });
    out.on('response', (answer) => { socket.end(`HTTP/1.1 ${answer.statusCode} ${answer.statusMessage}\r\nconnection: close\r\n\r\n`); answer.resume(); });
    out.on('error', () => socket.destroy());
    out.end();
  });
  /** A copy that has started again gets requests at once. */
  server.wake = (port) => copies.forEach((copy) => { if (copy.port === port) copy.skipUntil = 0; });
  return server;
}

module.exports = { createBalancer };
