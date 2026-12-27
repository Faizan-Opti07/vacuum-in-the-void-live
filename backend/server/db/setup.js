// Connects the project to your own PostgreSQL. Run:  npm run db:setup
// It asks for your PostgreSQL password, creates the database, writes .env, and adds the tables and the demo data.
// It never deletes data, so it is safe to run again.
// Other settings, if yours are different: PGHOST, PGPORT, PGUSER, PGDATABASE, PGPASSWORD.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { Client } = require('pg');

const folder = path.join(__dirname, '..');
const envFile = path.join(folder, '.env');
const host = process.env.PGHOST || 'localhost';
const port = Number(process.env.PGPORT) || 5432;
const user = process.env.PGUSER || 'postgres';
const database = process.env.PGDATABASE || 'vitv_db';

/** Asks without showing what is typed. */
function askPassword(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) {
      console.error('Run this in a terminal, so that you can type your password.');
      process.exit(1);
    }
    let typed = '';
    stdin.setRawMode(true); // First of all, so that not even a fast paste is shown
    stdout.write(question);
    stdin.setEncoding('utf8');
    stdin.resume();
    const read = (keys) => {
      for (const key of keys) {
        if (key === '\u0003') { stdout.write('\n'); process.exit(1); } // Ctrl+C
        if (key === '\r' || key === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', read);
          stdout.write('\n');
          resolve(typed);
          return;
        }
        if (key === '\u007f' || key === '\b') typed = typed.slice(0, -1);
        else if (key >= ' ') typed += key;
      }
    };
    stdin.on('data', read);
  });
}

/** The settings file with the new address. Everything else in it stays. */
function settings(address) {
  const old = fs.readFileSync(fs.existsSync(envFile) ? envFile : path.join(folder, '.env.example'), 'utf8');
  const lines = old.split(/\r?\n/);
  const place = lines.findIndex((line) => /^\s*DATABASE_URL=/.test(line));
  const text = lines.map((line, i) => (i === place ? `DATABASE_URL=${address}` : line));
  if (place < 0) text.push(`DATABASE_URL=${address}`);
  return text.join('\n').replace('change_this_to_a_long_random_string', () => crypto.randomBytes(48).toString('hex'));
}

function explain(err) {
  if (err.code === '28P01') return 'That password is not right. It is the one you chose when you installed PostgreSQL.';
  if (err.code === 'ECONNREFUSED') return `PostgreSQL does not answer on ${host}:${port}. Is it installed and running? pgAdmin alone is not enough.`;
  return err.message || err.code;
}

(async () => {
  const password = process.env.PGPASSWORD || await askPassword(`PostgreSQL password of "${user}" (it stays hidden while you type): `);
  const client = new Client({ host, port, user, password, database: 'postgres' });
  try {
    await client.connect();
    const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
    if (!found.rowCount) await client.query(`CREATE DATABASE ${client.escapeIdentifier(database)}`);
    console.log(found.rowCount ? `Database ${database} is already there.` : `Database ${database} created.`);
  } catch (err) {
    console.error(explain(err));
    process.exitCode = 1;
    return;
  } finally {
    await client.end().catch(() => {});
  }

  const address = `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${encodeURIComponent(database)}`;
  fs.writeFileSync(envFile, settings(address), { mode: 0o600 });
  console.log('Settings saved in backend/server/.env');

  for (const script of ['init.js', 'seed.js']) {
    const { status } = spawnSync(process.execPath, [path.join(__dirname, script)], { cwd: folder, stdio: 'inherit', env: { ...process.env, DATABASE_URL: address } });
    if (status) { process.exitCode = status; return; }
  }
  console.log(`\nReady. In pgAdmin: Servers > PostgreSQL > Databases > ${database} > Schemas > public > Tables.`);
  console.log('Not there yet? Right-click "Databases" and choose Refresh.');
})();
