export type LabCategory =
  | 'Linux'
  | 'Penetration Testing'
  | 'SOC'
  | 'Digital Forensics'
  | 'Networking'
  | 'Web Security'
  | 'Cloud Security'
  | 'Malware Analysis'
  | 'Cryptography'

export type LabWorkspace = 'terminal' | 'netpath' | 'soc' | 'forensics' | 'web' | 'cloud' | 'malware' | 'phishing' | 'crypto' | 'code' | 'lan' | 'target' | 'firewall'
export type LabDifficulty = 'Beginner' | 'Easy' | 'Medium' | 'Hard'

export interface LabCheckpoint {
  question: string
  answer: string
  /** Other correct wordings, e.g. the abbreviation the hint mentions. */
  accept?: string[]
  hint: string
}

export interface Lab {
  slug: string
  title: string
  subtitle: string
  category: LabCategory
  difficulty: LabDifficulty
  duration: number
  xp: number
  workspace: LabWorkspace
  tone: 'lime' | 'cyan' | 'violet' | 'orange' | 'red' | 'green'
  machine: boolean
  featured?: boolean
  /** Shown wide, with a photo, at the top of its group. */
  spotlight?: boolean
  objectives: [string, string, string]
  checkpoint: LabCheckpoint
}

export const labs: Lab[] = [
  {
    slug: 'linux-fundamentals', title: 'Linux Fundamentals', subtitle: 'Navigate the shell, manage files, users and permissions.', category: 'Linux', difficulty: 'Beginner', duration: 90, xp: 300, workspace: 'terminal', tone: 'green', machine: true, featured: true,
    objectives: ['Navigate the Linux filesystem confidently', 'Read and change Unix file permissions', 'Find files and inspect running processes'],
    checkpoint: { question: 'Which command prints the current working directory?', answer: 'pwd', hint: 'The command name is short for “print working directory”.' },
  },
  {
    slug: 'linux-mastery', title: 'Linux Mastery', subtitle: 'Services, processes, networking, storage and shell automation.', category: 'Linux', difficulty: 'Medium', duration: 150, xp: 550, workspace: 'terminal', tone: 'lime', machine: true,
    objectives: ['Control services with systemd', 'Diagnose resource and network issues', 'Automate administration with Bash'],
    checkpoint: { question: 'Which systemctl action starts a service automatically at boot?', answer: 'enable', accept: ['systemctl enable'], hint: 'It is different from starting the service immediately.' },
  },
  {
    slug: 'linux-privilege-escalation', title: 'Linux Privilege Escalation', subtitle: 'Safely identify local configuration weaknesses in a sandbox.', category: 'Linux', difficulty: 'Hard', duration: 120, xp: 700, workspace: 'terminal', tone: 'red', machine: true,
    objectives: ['Enumerate users, groups and sudo policy', 'Audit SUID files and scheduled jobs', 'Document secure remediation steps'],
    checkpoint: { question: 'Which command lists the current user’s permitted sudo commands?', answer: 'sudo -l', hint: 'Use sudo with the lowercase list flag.' },
  },
  {
    slug: 'pentest-foundations', title: 'Penetration Testing Foundations', subtitle: 'Learn the legal, repeatable penetration-testing workflow.', category: 'Penetration Testing', difficulty: 'Beginner', duration: 110, xp: 400, workspace: 'web', tone: 'orange', machine: true, featured: true,
    objectives: ['Define scope and rules of engagement', 'Perform safe service enumeration', 'Write evidence-based findings'],
    checkpoint: { question: 'What document defines the authorized targets and testing limits?', answer: 'rules of engagement', accept: ['roe', 'the rules of engagement'], hint: 'It is commonly abbreviated as RoE.' },
  },
  {
    slug: 'network-enumeration', title: 'Network Enumeration', subtitle: 'Map hosts and services inside an authorized private range.', category: 'Penetration Testing', difficulty: 'Easy', duration: 75, xp: 320, workspace: 'netpath', tone: 'cyan', machine: true,
    objectives: ['Separate host discovery from service discovery', 'Interpret service banners and versions', 'Record findings without attacking live systems'],
    checkpoint: { question: 'Which TCP flag is used by a standard SYN discovery probe?', answer: 'syn', accept: ['syn flag'], hint: 'It is the first flag in the TCP three-way handshake.' },
  },
  {
    slug: 'web-pentest', title: 'Web Penetration Testing', subtitle: 'Inspect requests, sessions and access controls in a safe web app.', category: 'Penetration Testing', difficulty: 'Medium', duration: 140, xp: 600, workspace: 'web', tone: 'orange', machine: true,
    objectives: ['Map browser requests and application state', 'Test authentication and authorization boundaries', 'Explain impact and remediation clearly'],
    checkpoint: { question: 'Which HTTP status code usually means access is forbidden?', answer: '403', accept: ['403 forbidden'], hint: 'The server understood the request but refuses it.' },
  },
  {
    slug: 'metasploitable-2', title: 'Metasploitable 2 Range', subtitle: 'Scan a server that is weak on purpose, prove one weakness, then repair it and test again.', category: 'Penetration Testing', difficulty: 'Medium', duration: 90, xp: 650, workspace: 'target', tone: 'red', machine: true, spotlight: true,
    objectives: ['Scan a target you have permission for', 'Prove a weakness without doing damage', 'Repair the server and test it again'],
    checkpoint: { question: 'Which port gave a root shell to anybody who connected, without a password?', answer: '1524', accept: ['port 1524', '1524/tcp'], hint: 'Its service is called bindshell in the scan.' },
  },
  {
    slug: 'active-directory-basics', title: 'Active Directory Basics', subtitle: 'Understand domains, identities, Kerberos and common defenses.', category: 'Penetration Testing', difficulty: 'Medium', duration: 130, xp: 620, workspace: 'terminal', tone: 'violet', machine: true,
    objectives: ['Model domain users, computers and groups', 'Understand Kerberos authentication flow', 'Identify defensive identity controls'],
    checkpoint: { question: 'Which protocol is the default authentication protocol in modern Active Directory?', answer: 'kerberos', hint: 'It uses tickets rather than repeatedly sending passwords.' },
  },
  {
    slug: 'soc-fundamentals', title: 'SOC Fundamentals', subtitle: 'Triage alerts, establish severity and document investigations.', category: 'SOC', difficulty: 'Beginner', duration: 100, xp: 380, workspace: 'soc', tone: 'cyan', machine: false, featured: true,
    objectives: ['Understand the SOC analyst workflow', 'Prioritize alerts using evidence and impact', 'Build a concise investigation timeline'],
    checkpoint: { question: 'What is the first phase of handling a new security alert?', answer: 'triage', accept: ['alert triage', 'triaging'], hint: 'You determine whether it is real and how urgent it is.' },
  },
  {
    slug: 'siem-log-analysis', title: 'SIEM Log Analysis', subtitle: 'Query authentication, web and firewall logs to find an intrusion.', category: 'SOC', difficulty: 'Medium', duration: 120, xp: 560, workspace: 'soc', tone: 'cyan', machine: false,
    objectives: ['Filter high-volume event data', 'Correlate activity across multiple hosts', 'Pin decisive evidence to a case'],
    checkpoint: { question: 'Which field identifies the system that generated an event?', answer: 'host', accept: ['hostname', 'host field'], hint: 'It is commonly paired with source and timestamp.' },
  },
  {
    slug: 'threat-hunting', title: 'Threat Hunting', subtitle: 'Turn hypotheses into repeatable hunts using endpoint telemetry.', category: 'SOC', difficulty: 'Hard', duration: 150, xp: 780, workspace: 'soc', tone: 'violet', machine: false,
    objectives: ['Write a falsifiable hunting hypothesis', 'Pivot across process and network telemetry', 'Convert findings into detection logic'],
    checkpoint: { question: 'What should every threat hunt begin with?', answer: 'hypothesis', accept: ['a hypothesis'], hint: 'It is a testable statement about adversary behavior.' },
  },
  {
    slug: 'incident-response', title: 'Incident Response', subtitle: 'Scope, contain and recover from a simulated enterprise breach.', category: 'SOC', difficulty: 'Hard', duration: 160, xp: 820, workspace: 'soc', tone: 'red', machine: false,
    objectives: ['Build a reliable incident timeline', 'Choose containment with limited business impact', 'Record lessons and detection improvements'],
    checkpoint: { question: 'Which phase stops an incident from spreading further?', answer: 'containment', accept: ['contain', 'containment phase'], hint: 'It follows identification and comes before eradication.' },
  },
  {
    slug: 'digital-forensics-fundamentals', title: 'Digital Forensics Fundamentals', subtitle: 'Preserve evidence and inspect disk, memory and metadata.', category: 'Digital Forensics', difficulty: 'Beginner', duration: 105, xp: 420, workspace: 'forensics', tone: 'violet', machine: false, featured: true,
    objectives: ['Preserve evidence and chain of custody', 'Read timestamps and file metadata', 'Separate observations from conclusions'],
    checkpoint: { question: 'What process records who handled evidence and when?', answer: 'chain of custody', accept: ['the chain of custody'], hint: 'It protects the integrity and accountability of evidence.' },
  },
  {
    slug: 'memory-forensics', title: 'Memory Forensics', subtitle: 'Investigate processes, connections and injected code in RAM.', category: 'Digital Forensics', difficulty: 'Hard', duration: 145, xp: 760, workspace: 'forensics', tone: 'violet', machine: false,
    objectives: ['Identify suspicious process relationships', 'Recover active network connections', 'Find evidence of injected execution'],
    checkpoint: { question: 'Which volatile evidence source is lost when a computer powers off?', answer: 'memory', accept: ['ram', 'volatile memory'], hint: 'It is also called RAM.' },
  },
  {
    slug: 'network-forensics', title: 'Network Forensics', subtitle: 'Reconstruct a compromise from packet captures and flow records.', category: 'Digital Forensics', difficulty: 'Medium', duration: 125, xp: 610, workspace: 'forensics', tone: 'cyan', machine: false,
    objectives: ['Follow protocol conversations', 'Extract indicators from packet metadata', 'Reconstruct attacker and victim behavior'],
    checkpoint: { question: 'Which file format commonly stores captured network packets?', answer: 'pcap', accept: ['pcapng', '.pcapng'], hint: 'Wireshark opens it directly.' },
  },
  {
    slug: 'lan-builder', title: 'Build Your First LAN', subtitle: 'Place PCs, switches, a server and a router, cable them, and watch packets travel.', category: 'Networking', difficulty: 'Beginner', duration: 40, xp: 320, workspace: 'lan', tone: 'cyan', machine: false, featured: true,
    objectives: ['Connect devices and give them IP addresses', 'Run a web server and find it by name with DNS', 'Join two networks with a router'],
    checkpoint: { question: 'Which device passes packets from one network to another?', answer: 'router', accept: ['a router', 'the router'], hint: 'A switch only works inside one network. You used the other box for the last task.' },
  },
  {
    slug: 'build-a-dmz', title: 'Build a DMZ', subtitle: 'Segment a public web server and stop lateral movement.', category: 'Networking', difficulty: 'Medium', duration: 45, xp: 250, workspace: 'netpath', tone: 'lime', machine: false,
    objectives: ['Create security zones', 'Write stateful firewall rules', 'Simulate and block an attack path'],
    checkpoint: { question: 'Which rule stops the pivot to the database?', answer: '2', accept: ['rule 2'], hint: 'Follow the first-match firewall order.' },
  },
  {
    slug: 'live-firewall', title: 'Live Firewall', subtitle: 'Traffic is running. Write rules that keep customers in and attackers out, and see them work at once.', category: 'Networking', difficulty: 'Medium', duration: 45, xp: 480, workspace: 'firewall', tone: 'orange', machine: true, featured: true, spotlight: true,
    objectives: ['Allow SSH for one address only', 'Stop a flood without losing customers', 'Close everything that nobody needs'],
    checkpoint: { question: 'The infected office PC calls a server outside. On which port?', answer: '4444', accept: ['port 4444', '4444/tcp'], hint: 'Look in the live log for “Infected PC calls its owner”, or type log.' },
  },
  {
    slug: 'subnetting-lab', title: 'Subnetting Challenge', subtitle: 'Design address plans and verify routes visually.', category: 'Networking', difficulty: 'Easy', duration: 60, xp: 280, workspace: 'netpath', tone: 'green', machine: false,
    objectives: ['Calculate network and broadcast addresses', 'Divide a network into equal subnets', 'Validate routing between subnets'],
    checkpoint: { question: 'How many usable host addresses are in a /24 IPv4 subnet?', answer: '254', hint: 'Subtract the network and broadcast addresses from 256.' },
  },
  {
    slug: 'owasp-top-ten', title: 'OWASP Top 10 Lab', subtitle: 'Recognize and remediate common web application risks.', category: 'Web Security', difficulty: 'Medium', duration: 150, xp: 680, workspace: 'web', tone: 'orange', machine: true,
    objectives: ['Recognize vulnerable request patterns', 'Test controls in an isolated application', 'Connect findings to secure coding fixes'],
    checkpoint: { question: 'Which control prevents untrusted data from becoming SQL syntax?', answer: 'parameterized queries', accept: ['parameterised queries', 'parameterized query', 'parameterised query', 'prepared statements', 'prepared statement'], hint: 'They are also called prepared statements.' },
  },
  {
    slug: 'cloud-security-basics', title: 'Cloud Security Basics', subtitle: 'Audit identity, storage and network controls in a cloud sandbox.', category: 'Cloud Security', difficulty: 'Medium', duration: 120, xp: 590, workspace: 'cloud', tone: 'cyan', machine: false,
    objectives: ['Apply least privilege to cloud identities', 'Detect exposed object storage', 'Review cloud network boundaries'],
    checkpoint: { question: 'Which principle grants only the permissions required for a task?', answer: 'least privilege', accept: ['principle of least privilege', 'least privileges'], hint: 'It reduces the blast radius of compromised credentials.' },
  },
  {
    slug: 'malware-triage', title: 'Malware Triage', subtitle: 'Safely inspect file metadata, strings and behavior reports.', category: 'Malware Analysis', difficulty: 'Medium', duration: 115, xp: 640, workspace: 'malware', tone: 'red', machine: false,
    objectives: ['Calculate and use cryptographic hashes', 'Identify suspicious strings and imports', 'Summarize observable behavior safely'],
    checkpoint: { question: 'Which SHA family member produces a 256-bit file hash?', answer: 'sha-256', hint: 'Its name includes the number of output bits.' },
  },
  {
    slug: 'phishing-analysis', title: 'Phishing Analysis', subtitle: 'Take a suspicious email apart and respond before anyone else clicks.', category: 'SOC', difficulty: 'Easy', duration: 40, xp: 340, workspace: 'phishing', tone: 'orange', machine: false,
    objectives: ['Read email headers for signs of spoofing', 'Find out who really owns a link', 'Choose a complete response'],
    checkpoint: { question: 'Which policy tells mail servers what to do with a message that fails SPF and DKIM?', answer: 'dmarc', accept: ['dmarc policy'], hint: 'Five letters. You saw it in the Authentication-Results header.' },
  },
  {
    slug: 'cryptography-basics', title: 'Cryptography Basics', subtitle: 'See what hashing, encryption and salting really do.', category: 'Cryptography', difficulty: 'Beginner', duration: 45, xp: 360, workspace: 'crypto', tone: 'violet', machine: false,
    objectives: ['Show how a hash reveals tampering', 'Break a weak cipher by trying every key', 'Explain why stored passwords need a salt'],
    checkpoint: { question: 'What do we call the random value that is added to a password before it is hashed?', answer: 'salt', accept: ['a salt', 'the salt'], hint: 'You probably have some in the kitchen.' },
  },
  {
    slug: 'secure-coding', title: 'Secure Coding', subtitle: 'Find the vulnerable line, then choose the fix that really works.', category: 'Web Security', difficulty: 'Medium', duration: 55, xp: 520, workspace: 'code', tone: 'green', machine: false,
    objectives: ['Stop SQL injection at its source', 'Show user text without running it', 'Check ownership on the server'],
    checkpoint: { question: 'Where must an access check run: on the client or on the server?', answer: 'server', accept: ['on the server', 'the server', 'server side', 'serverside'], hint: 'A visitor can change everything in their own browser.' },
  },
]

export const labCategories: Array<'All' | LabCategory> = ['All', 'Linux', 'Penetration Testing', 'SOC', 'Digital Forensics', 'Networking', 'Web Security', 'Cloud Security', 'Malware Analysis', 'Cryptography']

/** Ignores case, spaces and punctuation, so "sha256" and "SHA-256" are the same answer. */
export function isCheckpointAnswer(checkpoint: LabCheckpoint, answer: string) {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
  const given = normalize(answer)
  return given !== '' && [checkpoint.answer, ...(checkpoint.accept ?? [])].some(item => normalize(item) === given)
}

export function findLab(slug: string | undefined) {
  return labs.find(lab => lab.slug === slug)
}
