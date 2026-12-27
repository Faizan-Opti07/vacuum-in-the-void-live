// Creates all tables. Run:  npm run db:init   (or npm run db:reset to wipe + recreate)
const fs = require('fs');
const path = require('path');
const pool = require('../config/db');

(async () => {
  try {
    if (process.argv.includes('--reset')) {
      console.log('Resetting schema (all data will be deleted)...');
      await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    }
    const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await pool.query(sql);
    const { rows } = await pool.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name"
    );
    console.log(`Done. ${rows.length} tables:`, rows.map((r) => r.table_name).join(', '));
  } catch (err) {
    console.error('DB init failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
