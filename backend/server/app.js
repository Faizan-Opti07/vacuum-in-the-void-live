require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const pool = require('./config/db');
const cache = require('./services/cache');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
// X-Forwarded-For is believed only when it comes from a proxy. Otherwise anybody could invent an address and pass the rate limiter.
// Default: a proxy on this computer (load balancer, dev server). In Docker the proxy is another container: TRUST_PROXY=1.
app.set('trust proxy', process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) : 'loopback');

const INSTANCE_PORT = process.env.PORT || '3000';
app.use((req, res, next) => { res.setHeader('X-Served-By', `port-${INSTANCE_PORT}`); next(); }); // which copy answered (load balancer demo)

app.use(helmet());
app.use(cors({ exposedHeaders: ['X-Served-By'] }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/engine', require('./routes/engineRoutes')); // Engine Room: shows how a request travels (has its own limits)
app.use('/api', apiLimiter);

// Health check: also proves the database is connected
app.get('/api/health', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT NOW() AS time');
    res.json({ success: true, status: 'ok', database: 'connected', cache: cache.backend(), instance: { port: Number(INSTANCE_PORT), pid: process.pid }, time: rows[0].time });
  } catch (err) {
    res.status(500).json({ success: false, status: 'error', database: 'disconnected', message: err.message });
  }
});

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api', require('./routes/networkRoutes'));     // networks + devices
app.use('/api', require('./routes/connectionRoutes'));  // links between devices
app.use('/api', require('./routes/serviceRoutes'));     // ports / services / CVEs
app.use('/api', require('./routes/firewallRoutes'));    // firewall rules + packet tester
app.use('/api', require('./routes/graphRoutes'));       // path finding + reachability
app.use('/api', require('./routes/attackRoutes'));      // attack dry-run (3-stage model)
app.use('/api', require('./routes/scoreRoutes'));       // security score + recommendations
app.use('/api', require('./routes/simulationRoutes'));  // saved simulations, history, what-if
app.use('/api', require('./routes/gamificationRoutes')); // wallet, courses, daily mission
app.use('/api/auth', require('./routes/availabilityRoutes')); // Bloom-filter username/email check
app.use('/api', require('./routes/progressRoutes'));     // website lab progress + leaderboard
app.use('/api', require('./routes/certificateRoutes'));  // certificates + public verification
app.use('/api', require('./routes/safetyRoutes'));       // blocked people + reports from team rooms
app.use('/api', require('./routes/expertRoutes'));       // verified experts + their live sessions
app.use('/api', require('./routes/battleRoutes'));       // finished matches of Red vs Blue
app.use('/api', require('./routes/rekoRoutes'));        // AI answers for REKo
// One-service hosting (Render): the same server also sends the built website. Docker Compose uses Nginx for this instead.
if (process.env.WEBSITE_DIR) {
  const path = require('path');
  const site = path.resolve(process.env.WEBSITE_DIR);
  const page = {
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
  };
  app.use(express.static(site, { index: false, redirect: false, setHeaders: (res) => res.set(page) }));
  // Every other page address belongs to the website, which picks the page itself.
  app.get(/^\/(?!api(\/|$)).*/, (req, res) => res.set(page).sendFile(path.join(site, 'index.html')));
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
