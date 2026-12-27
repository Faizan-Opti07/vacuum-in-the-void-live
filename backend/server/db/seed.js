// Demo data: 3 accounts + sample experts (sampleExperts.js) + the NovaTech lab network + 3 saved simulations.
//   npm run db:seed            (does nothing if the demo data already exists)
//   npm run db:seed -- --force (deletes the demo accounts and creates them again)
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const userModel = require('../models/userModel');
const networkModel = require('../models/networkModel');
const deviceModel = require('../models/deviceModel');
const connectionModel = require('../models/connectionModel');
const serviceModel = require('../models/serviceModel');
const firewallModel = require('../models/firewallModel');
const { addSampleExperts } = require('./sampleExperts');
const simulationService = require('../services/simulationService');

const PASSWORD = 'Demo@12345';
const ACCOUNTS = [
  { username: 'demo_student', email: 'student@vitv.test', role: 'student' },
  { username: 'demo_instructor', email: 'instructor@vitv.test', role: 'instructor' },
  { username: 'demo_admin', email: 'admin@vitv.test', role: 'admin' },
];

async function createAccount(a, hash) {
  const user = await userModel.createWithStarterGrant({ username: a.username, email: a.email, passwordHash: hash, timezoneOffset: 300 });
  if (a.role !== 'student') await pool.query('UPDATE users SET role = $1 WHERE user_id = $2', [a.role, user.user_id]);
  return user;
}

async function buildNovaTech(userId) {
  const net = await networkModel.create(userId, { name: 'NovaTech (demo)', description: 'Attacker and customer -> FW-1 -> router -> web; router -> FW-2 -> database' });
  const mk = (name, type, ip, x, y) => deviceModel.create(net.network_id, { device_name: name, device_type: type, ip_address: ip, subnet_mask: '10.0.0.0/24', pos_x: x, pos_y: y });
  const attacker = await mk('Attacker', 'PC', '185.220.101.5', 50, 80);
  const customer = await mk('Customer', 'PC', '203.0.113.9', 50, 240);
  const fw1 = await mk('FW-1', 'FIREWALL', '10.0.0.1', 250, 160);
  const router = await mk('Router', 'ROUTER', '10.0.0.2', 450, 160);
  const web = await mk('Web-Server', 'SERVER', '10.0.0.5', 650, 80);
  const fw2 = await mk('FW-2', 'FIREWALL', '10.0.1.1', 650, 240);
  const db = await mk('Database', 'DATABASE', '10.0.1.5', 850, 240);
  for (const [a, b] of [[attacker, fw1], [customer, fw1], [fw1, router], [router, web], [router, fw2], [fw2, db]]) {
    await connectionModel.create(net.network_id, { source_device_id: a.device_id, target_device_id: b.device_id, cost_metric: 1, bandwidth_mbps: 1000 });
  }
  const svc = (d, port, name, version, cve) => serviceModel.create(d.device_id,
    { port_number: port, protocol: 'TCP', service_name: name, service_version: version, is_vulnerable: Boolean(cve), cve_id: cve || null });
  await svc(web, 80, 'HTTP', '2.4.49', 'CVE-2021-41773');
  await svc(web, 22, 'SSH', '8.0');
  await svc(web, 8080, 'Tomcat', '2.14.1', 'CVE-2021-44228');
  await svc(db, 445, 'SMB', '1.0', 'CVE-2017-0144');
  await svc(db, 3306, 'MySQL', '5.7');
  const rule = (d, priority, dst, port, source = '0.0.0.0/0') => firewallModel.create(d.device_id,
    { priority, source_cidr: source, destination_cidr: dst, protocol: 'TCP', destination_port: port, action: 'ALLOW' });
  await rule(fw1, 1, '10.0.0.5/32', 80);
  await rule(fw1, 2, '10.0.0.5/32', 22);
  await rule(fw2, 1, '10.0.1.5/32', 3306, '10.0.0.5/32');
  return { net, attacker, web, db };
}

async function buildTemplate(userId) {
  const net = await networkModel.create(userId, { name: 'Starter template: flat office network', description: 'Two PCs, a router and a server on one subnet', is_template: true });
  const pc1 = await deviceModel.create(net.network_id, { device_name: 'PC-1', device_type: 'PC', ip_address: '10.0.0.10', subnet_mask: '10.0.0.0/24' });
  const pc2 = await deviceModel.create(net.network_id, { device_name: 'PC-2', device_type: 'PC', ip_address: '10.0.0.11', subnet_mask: '10.0.0.0/24' });
  const router = await deviceModel.create(net.network_id, { device_name: 'Router', device_type: 'ROUTER', ip_address: '10.0.0.1', subnet_mask: '10.0.0.0/24' });
  const server = await deviceModel.create(net.network_id, { device_name: 'File-Server', device_type: 'SERVER', ip_address: '10.0.0.20', subnet_mask: '10.0.0.0/24' });
  for (const d of [pc1, pc2, server]) {
    await connectionModel.create(net.network_id, { source_device_id: d.device_id, target_device_id: router.device_id, cost_metric: 1, bandwidth_mbps: 1000 });
  }
}

(async () => {
  try {
    const force = process.argv.includes('--force');
    const existing = await pool.query('SELECT user_id FROM users WHERE email = ANY($1)', [ACCOUNTS.map((a) => a.email)]);
    if (existing.rowCount && !force) {
      await addSampleExperts();
      console.log('Demo data already exists. Use "npm run db:seed -- --force" to recreate it.');
      return;
    }
    if (existing.rowCount) {
      await pool.query('DELETE FROM users WHERE email = ANY($1)', [ACCOUNTS.map((a) => a.email)]); // cascades to everything they own
      console.log('Old demo accounts deleted.');
    }
    const hash = await bcrypt.hash(PASSWORD, 12);
    const [student, instructor] = [await createAccount(ACCOUNTS[0], hash), await createAccount(ACCOUNTS[1], hash)];
    await createAccount(ACCOUNTS[2], hash);
    await addSampleExperts();

    const nova = await buildNovaTech(student.user_id);
    await buildTemplate(instructor.user_id);

    // 3 saved simulations so history, timeline, what-if and the certificate have data to show
    const run = (type, from, to) => simulationService.runAndSave(student.user_id, nova.net.network_id,
      { attack_type: type, attacker_device_id: from.device_id, target_device_id: to.device_id, params: {} });
    const s1 = await run('EXPLOIT', nova.attacker, nova.web);
    await run('PORT_SCAN', nova.attacker, nova.web);
    await run('EXPLOIT', nova.attacker, nova.db);
    await pool.query("UPDATE devices SET security_status = 'SECURE' WHERE network_id = $1", [nova.net.network_id]); // fresh lab for the demo

    console.log('\nDemo data created.');
    console.log(`  Network: NovaTech (demo)   security score ${s1.security_score.score}   3 saved simulations`);
    console.log('  Accounts (password for all: ' + PASSWORD + ')');
    ACCOUNTS.forEach((a) => console.log(`    ${a.role.padEnd(10)} ${a.email}`));
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
