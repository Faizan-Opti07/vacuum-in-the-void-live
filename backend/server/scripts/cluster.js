// Starts several copies of the server and a load balancer in front of them.
//   npm run cluster            3 copies          npm run cluster -- 2     2 copies
// The balancer listens on PORT (the address the website already uses), the copies on the ports after it.
// To use Nginx instead (deploy/nginx.conf):  npm run cluster -- 3 --no-balancer   puts the copies on 3001, 3002, 3003.
require('dotenv').config({ quiet: true });
const { spawn } = require('child_process');
const path = require('path');
const { createBalancer } = require('./balancer');

const args = process.argv.slice(2);
const withBalancer = !args.includes('--no-balancer');
const count = Math.min(16, Math.max(1, Number(args.find((a) => /^\d+$/.test(a))) || 3));
const port = Number(process.env.PORT) || 3000;
const firstPort = Number(process.env.CLUSTER_BASE_PORT) || (withBalancer ? port + 1 : 3001);
const ports = Array.from({ length: count }, (_, i) => firstPort + i);

// Create the certificate keys ONCE, before the copies start (avoids two copies writing different keys)
try { require('../services/certificateSigner').publicKeyPem(); } catch (e) { console.warn('[cluster] key check skipped:', e.message); }

let stopping = false;
const children = new Map();
const running = Object.fromEntries(ports.map((copyPort) => [copyPort, false]));
const balancer = withBalancer ? createBalancer(ports) : null;
const tellAll = () => children.forEach((child) => { if (child.connected) child.send({ copies: running }, () => {}); });

/** For the Engine Room page: switches off the last copy as if it had crashed. Never the first one, because the team rooms live there. */
function stopCopy(asker, { id }) {
  const all = ports.every((copyPort) => running[copyPort]);
  const victim = ports.length > 1 && all ? ports.at(-1) : null;
  asker.send({ stopping: { id, port: victim, reason: 'One copy is already off. It is starting again.' } }, () => {});
  if (victim) setTimeout(() => children.get(victim)?.kill('SIGKILL'), 200); // the answer goes out first: the last copy may be the one that was asked
}
function start(copyPort, tries = 0) {
  const began = Date.now();
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: String(copyPort) }, stdio: ['inherit', 'inherit', 'inherit', 'ipc'] });
  children.set(copyPort, child);
  child.on('message', (message) => {
    // Without Redis the copies talk to each other through here (services/bus.js)
    if (message.bus) children.forEach((other) => { if (other !== child && other.connected) other.send(message, () => {}); });
    if (message.ready) { running[copyPort] = true; balancer?.wake(copyPort); tellAll(); }
    if (message.stopCopy) stopCopy(child, message.stopCopy);
  });
  child.on('exit', (code) => {
    if (stopping) return;
    running[copyPort] = false;
    tellAll();
    const failed = Date.now() - began > 5000 ? 0 : tries + 1; // stopping at once again and again: wait longer each time
    const seconds = Math.min(30, 2 ** failed);
    console.log(`[cluster] copy on port ${copyPort} stopped (code ${code}), starting it again in ${seconds} s`);
    setTimeout(() => { if (!stopping) start(copyPort, failed); }, seconds * 1000);
  });
}
ports.forEach((copyPort) => start(copyPort));
console.log(`[cluster] ${count} copies on ports ${ports.join(', ')}`);

function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  children.forEach((child) => child.kill());
  process.exit(code);
}
process.on('SIGINT', () => stopAll());
process.on('SIGTERM', () => stopAll());

if (balancer) {
  balancer
    .on('error', (err) => { console.error(err.code === 'EADDRINUSE' ? `[balancer] Port ${port} is in use. Stop "npm run dev:backend" first.` : err.message); stopAll(1); })
    .listen(port, () => console.log(`[balancer] http://localhost:${port} shares the work between them`));
}
