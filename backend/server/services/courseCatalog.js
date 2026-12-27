// The 20-module curriculum from the design document (section 1.5) with token prices.
// Beginner 100, Intermediate 200, Advanced 300. free_core modules are ALWAYS accessible (US-19).
const COST = { 1: 100, 2: 200, 3: 300 };
const LEVEL_NAME = { 1: 'Beginner Foundations', 2: 'Intermediate Skills', 3: 'Advanced Specialisations' };

const RAW = [
  [1, 'MOD-01', 'Computer & Operating System Basics', false],
  [1, 'MOD-02', 'Networking Fundamentals', true],
  [1, 'MOD-03', 'Linux Essentials for Security', false],
  [1, 'MOD-04', 'Cybersecurity Fundamentals', true],
  [1, 'MOD-05', 'Web & Internet Architecture', false],
  [1, 'MOD-06', 'Security Tooling & Safe Lab Environments', false],
  [2, 'MOD-07', 'Network Security & Attack Path Simulation', false],
  [2, 'MOD-08', 'Security Monitoring & SIEM Analysis', false],
  [2, 'MOD-09', 'SOC Analyst Triage & Cyber Investigation Room', false],
  [2, 'MOD-10', 'Web Application Security & OWASP Top 10', false],
  [2, 'MOD-11', 'Ethical Hacking & Reconnaissance', false],
  [2, 'MOD-12', 'Digital Forensics & Threat Intelligence', false],
  [2, 'MOD-13', 'Python Scripting for Security Automation', false],
  [3, 'MOD-14', 'Red Team & Advanced Penetration Testing', false],
  [3, 'MOD-15', 'Blue Team Defense & Proactive Threat Hunting', false],
  [3, 'MOD-16', 'DevSecOps & Cloud Infrastructure Security', false],
  [3, 'MOD-17', 'Digital Forensics & Sandboxed Malware Triage', false],
  [3, 'MOD-18', 'Advanced Network Defense & Zero-Trust Architecture', false],
  [3, 'MOD-19', 'Purple Team Operations & Detection Engineering', false],
  [3, 'MOD-20', 'Capstone CTF Enterprise Defense Mission', false],
];

const COURSES = RAW.map(([level, module_id, title, free_core]) => ({
  module_id, title, level, level_name: LEVEL_NAME[level], cost: COST[level], free_core,
}));

const findCourse = (id) => COURSES.find((c) => c.module_id === String(id).toUpperCase()) || null;

module.exports = { COURSES, findCourse };
