// Made-up experts for the Constellation page, to try out profiles, seats, live calls and the admin check.
//   npm run db:experts               adds them; when all their sessions are over it plans new ones
//   npm run db:experts -- --remove   deletes them with everything they own
// Nobody here is a real person. The website shows "Sample" next to them and never the verified tick.
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const userModel = require('../models/userModel');

// On a public server the shared demo password would let anybody sign in as an expert, so there each one gets a random password nobody knows.
const PASSWORD = process.env.NODE_ENV === 'production' ? require('node:crypto').randomBytes(24).toString('base64url') : 'Demo@12345';
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const emailOf = (id) => `${id}@experts.vitv.test`;

/** sessions: title, starts after, minutes, seats, seats already taken, about */
const EXPERTS = [
  { id: 'sample_sana', name: 'Sana Mirzavi', headline: 'Head of Security Operations', company: 'Example Bank', years: 14, held: 9, skills: ['soc', 'incident-response', 'threat-intelligence'],
    bio: 'I lead a team of 30 analysts who watch a bank day and night. We look at about 4,000 alerts a day and only a few of them matter. I can tell you how we find those few, and what I look for when I hire a junior analyst.',
    sessions: [['A day in a security operations centre', 10 * MINUTE, 45, 12, 2, 'What an analyst really does in one shift, from the first alert to the handover. Bring your questions about getting the first job.'],
      ['Writing alerts that people trust', 6 * DAY, 60, 12, 0, 'Why most alerts are ignored, and how to tune a rule until your team believes it.']] },
  { id: 'sample_daniel', name: 'Daniel Okorie-Lindt', headline: 'Principal Penetration Tester', company: 'Example Red Team', years: 12, held: 6, skills: ['penetration-testing', 'application-security', 'network-security'],
    bio: 'I break into companies with their written permission and then help them close the door. Half of my work is the report: a finding that nobody understands will never be fixed. Ask me about scope, tools and the first year in this job.',
    sessions: [['How a real penetration test runs', 3 * HOUR, 60, 8, 3, 'Scope, permission, testing and report. With an example of a finding, before and after a good rewrite.']] },
  { id: 'sample_meilin', name: 'Meilin Tashiro', headline: 'Cloud Security Architect', company: 'Example Cloud', years: 11, held: 4, skills: ['cloud-security', 'security-engineering', 'governance'],
    bio: 'I design cloud platforms where one wrong click does not open everything to the internet. My topics are identities, least privilege and checks that run before a change goes live.',
    sessions: [['The five cloud mistakes I see every month', 1 * DAY, 45, 3, 3, 'Open storage, too many rights, keys in code, missing logs and forgotten test accounts. This one is full, so you can see how that looks.']] },
  { id: 'sample_yusuf', name: 'Yusuf Demirhan', headline: 'Digital Forensics Lead', company: 'Example Forensics', years: 16, held: 11, skills: ['digital-forensics', 'incident-response'],
    bio: 'I collect evidence after a break-in so that it holds up in court. I have worked on more than 200 cases with disks, phones and memory images. I like to explain the chain of custody with real mistakes from my first years.',
    sessions: [['From a memory image to a timeline', 2 * DAY, 90, 10, 1, 'We follow one intrusion through processes, connections and files, and write down when everything happened.']] },
  { id: 'sample_anika', name: 'Anika Vossberg', headline: 'Senior Malware Analyst', company: 'Example Threat Lab', years: 9, held: 5, skills: ['malware-analysis', 'threat-intelligence'],
    bio: 'I take malicious programs apart in a closed lab to find out what they want and how to spot them. You do not need to be a genius in assembly to start. I show learners a safe first setup and the order in which I look at a file.',
    sessions: [['First look at a suspicious file', 3 * DAY, 60, 12, 4, 'Hashes, strings and behaviour, without ever running the file on your own computer.']] },
  { id: 'sample_rafael', name: 'Rafael Montelvo', headline: 'Application Security Engineer', company: 'Example Software', years: 8, held: 3, skills: ['application-security', 'security-engineering'],
    bio: 'I sit with developers and find problems before the code goes out. I came from web development, so I can tell you how to move into security without starting from zero.',
    sessions: [['From web developer to security engineer', 4 * DAY, 45, 4, 3, 'What I had to learn, what I already knew, and which projects helped in the interview. One seat is left.']] },
  { id: 'sample_priya', name: 'Priya Ramanujaya', headline: 'Applied Cryptographer', company: 'Example Labs', years: 13, held: 2, skills: ['cryptography', 'application-security'],
    bio: 'I check how products use encryption. The mathematics is almost never the problem: keys in the wrong place and home-made protocols are. I also work on the move to encryption that survives quantum computers.',
    sessions: [['Encryption mistakes in real apps', 5 * DAY, 60, 12, 0, 'Reused nonces, fast password hashes and keys in the source code, and what to use instead.']] },
  { id: 'sample_thomas', name: 'Thomas Eikeland-Roy', headline: 'Chief Information Security Officer', company: 'Example Energy', years: 22, held: 15, skills: ['governance', 'incident-response', 'security-engineering'],
    bio: 'I am responsible for the security of a power company. I speak about risk with the board and about patches with engineers on the same day. Ask me how decisions are made when there is never enough money or time.',
    sessions: [['What a CISO wants from a junior', 7 * DAY, 45, 12, 1, 'The skills on the job ad, and the ones that really decide. Time for a few CV questions at the end.']] },
  { id: 'sample_zainab', name: 'Zainab Qurayshani', headline: 'Network Security Engineer', company: 'Example Telecom', years: 7, held: 4, skills: ['network-security', 'soc'],
    bio: 'Firewalls, segments and strange traffic at three in the morning. I run the network protection of a telecom company and I love a clean rule set. I started on a help desk and learned the rest in a home lab.',
    sessions: [['Build a home lab for little money', 2 * DAY + 3 * HOUR, 60, 12, 2, 'An old computer, free tools and a plan for the first month.']] },
  { id: 'sample_kofi', name: 'Kofi Asantewell', headline: 'Threat Intelligence Manager', company: 'Example Insurance', years: 10, held: 7, skills: ['threat-intelligence', 'soc', 'governance'],
    bio: 'I follow the groups that attack our industry and turn that into something a team can use on Monday morning. Good intelligence is short, says how sure it is, and ends with a recommendation.',
    sessions: [] }, // an expert without a planned session
  { id: 'sample_applicant', name: 'Lena Harkvist', headline: 'Junior Security Analyst', company: 'Example Hosting', years: 2, held: 0, skills: ['soc', 'digital-forensics'], waiting: true,
    bio: 'I applied to join the Constellation. An admin has not checked me yet, so I am only on the page where admins look at applications. Use me to try out Verify and Refuse.',
    sessions: [] },
];

async function add() {
  await pool.query("DELETE FROM experts WHERE full_name = 'Sample Expert' AND is_sample"); // the only sample in older versions
  const hash = await bcrypt.hash(PASSWORD, 12);
  const people = [];
  let made = 0;
  for (const expert of EXPERTS) {
    let user = await userModel.findByEmail(emailOf(expert.id));
    if (!user) {
      user = await userModel.createWithStarterGrant({ username: expert.id, email: emailOf(expert.id), passwordHash: hash, timezoneOffset: 300 });
      made += 1;
    }
    const added = await pool.query(
      `INSERT INTO experts (user_id, full_name, headline, company, years, skills, bio, profile_url, proof_code, status, reviewed_at, is_sample)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'https://www.example.com/', 'VITV-SAMPLE22', $8::varchar, CASE WHEN $8::varchar = 'verified' THEN NOW() END, TRUE)
       ON CONFLICT DO NOTHING`,
      [user.user_id, expert.name, expert.headline, expert.company, expert.years, expert.skills, expert.bio, expert.waiting ? 'pending' : 'verified']);
    if (added.rowCount && expert.held) {
      await pool.query(
        `INSERT INTO expert_sessions (expert_id, title, starts_at, minutes, seats, status)
         SELECT $1, 'Earlier session ' || n, NOW() - make_interval(days => n * 9), 45, 12, 'ended' FROM generate_series(1, $2::int) n`, [user.user_id, expert.held]);
    }
    people.push({ ...expert, userId: user.user_id });
  }

  let planned = 0;
  for (const expert of people) {
    const { rowCount: busy } = await pool.query(
      "SELECT 1 FROM expert_sessions WHERE expert_id = $1 AND status IN ('planned','live') AND starts_at + make_interval(mins => minutes + 60) > NOW()", [expert.userId]);
    if (busy) continue;
    const guests = people.filter((other) => other.userId !== expert.userId).map((other) => other.userId);
    for (const [title, after, minutes, seats, taken, about] of expert.sessions) {
      const { rows } = await pool.query(
        'INSERT INTO expert_sessions (expert_id, title, about, starts_at, minutes, seats) VALUES ($1, $2, $3, $4, $5, $6) RETURNING session_id',
        [expert.userId, title, about, new Date(Date.now() + after), minutes, seats]);
      await pool.query('INSERT INTO session_seats (session_id, user_id) SELECT $1, UNNEST($2::uuid[])', [rows[0].session_id, guests.slice(0, taken)]);
      planned += 1;
    }
  }
  console.log(`Sample experts: ${made} added, ${EXPERTS.length} in total, ${planned} new sessions planned.`);
}

async function remove() {
  const { rowCount } = await pool.query('DELETE FROM users WHERE email = ANY($1)', [EXPERTS.map(({ id }) => emailOf(id))]);
  console.log(`${rowCount} sample experts removed.`);
}

module.exports = { EXPERTS, addSampleExperts: add, removeSampleExperts: remove };

if (require.main === module) {
  (process.argv.includes('--remove') ? remove() : add())
    .catch((err) => { console.error('Failed:', err.message); process.exitCode = 1; })
    .finally(() => pool.end());
}
