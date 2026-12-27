require('dotenv').config();

if (!process.env.JWT_SECRET || !process.env.DATABASE_URL) {
  console.error('Missing JWT_SECRET or DATABASE_URL. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const app = require('./app');
const cache = require('./services/cache');
const bloom = require('./services/bloomFilter');
const bus = require('./services/bus');
const { attachLive } = require('./live');
const PORT = process.env.PORT || 3000;

(async () => {
  await cache.init(); // Redis if available, otherwise in-memory (never blocks startup)
  await bus.init(); // messages between the copies of the server
  await bloom.init(); // load existing usernames/emails into the Bloom filter
  const server = app.listen(PORT, () => {
    console.log(`VITV server running on http://localhost:${PORT}`);
    if (process.connected) process.send({ ready: true }); // started by scripts/cluster.js
  });
  attachLive(server); // team rooms: shared labs, chat and calls
})();
