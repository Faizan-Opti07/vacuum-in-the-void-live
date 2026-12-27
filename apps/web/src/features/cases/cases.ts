/** Investigation cases. All companies, people, addresses and domains are invented or reserved for documentation. */
export type Severity = 'critical' | 'high' | 'medium' | 'low'
export interface CaseEvent { time: string; host: string; source: string; text: string; danger?: boolean }
export interface CaseQuestion { id: string; label: string; placeholder: string; answer: string; accept?: string[]; hint: string }
export interface Case {
  id: string
  number: string
  title: string
  summary: string
  difficulty: 'Easy' | 'Medium' | 'Hard'
  skills: string
  alerts: Array<{ severity: Severity; time: string; title: string; detail: string }>
  events: CaseEvent[]
  /** Bar heights in percent; the numbers in `spikes` and `peaks` are bar positions. */
  chart: { total: string; label: string; bars: number[]; spikes: number[]; peaks: number[]; axis: string[] }
  questions: CaseQuestion[]
  mentor: string
  /** The attack in order, drawn once the case is solved. */
  path: Array<{ label: string; detail: string }>
  closing: string
  next: { label: string; to: string }
}

export const cases: Case[] = [
  {
    id: 'midnight-breach', number: '001', title: 'The Midnight Breach', summary: '4.2 GB left db-01 at 02:14. Find out how it happened.', difficulty: 'Medium', skills: 'Web logs · lateral movement',
    alerts: [
      { severity: 'critical', time: '02:14', title: '4.2 GB outbound from db-01', detail: '10.0.2.20 → 198.51.100.156' },
      { severity: 'high', time: '01:57', title: 'SSH login web-01 → db-01', detail: 'user=backup_svc' },
      { severity: 'high', time: '01:41', title: 'httpd spawned /bin/sh', detail: 'host=web-01' },
      { severity: 'medium', time: '01:41', title: 'Path traversal pattern', detail: 'Reputation score 97%' },
    ],
    events: [
      { time: '01:12:03', host: 'fw-edge', source: '203.0.113.9', text: 'SYN dpt=22,80,443,3306' },
      { time: '01:40:58', host: 'web-01', source: '203.0.113.9', text: 'GET /index.html 200' },
      { time: '01:41:12', host: 'web-01', source: '203.0.113.9', text: 'GET /cgi-bin/.%2e/.%2e/bin/sh 200', danger: true },
      { time: '01:41:15', host: 'web-01', source: '203.0.113.9', text: 'POST /cgi-bin/ body="echo;id" 200', danger: true },
      { time: '01:41:16', host: 'web-01', source: '—', text: 'execve uid=33 /bin/sh -c id', danger: true },
      { time: '01:49:02', host: 'web-01', source: '—', text: 'open /opt/backup/.env uid=33' },
      { time: '01:57:40', host: 'db-01', source: '10.0.1.5', text: 'Accepted password for backup_svc', danger: true },
      { time: '02:02:31', host: 'db-01', source: 'localhost', text: 'mysqldump --all-databases' },
      { time: '02:14:09', host: 'db-01', source: '10.0.2.20', text: 'tcp/443 → 198.51.100.156 4.2GB', danger: true },
    ],
    chart: { total: '1,284', label: 'events overnight', bars: [22,16,26,13,23,19,28,21,18,15,25,19,21,18,14,20,17,24,21,17,15,19,23,18,30,25,21,18,27,20,25,17,22,55,32,25,26,23,20,70,58,32,29,27,25,34,30,28,40,37,32,88,79,42,35,31,28,24,21,18], spikes: [33, 39, 40], peaks: [51, 52], axis: ['23:00', '00:00', '01:00', '02:00', '03:00'] },
    questions: [
      { id: 'vector', label: 'Which vulnerability let them in?', placeholder: 'CVE number', answer: 'CVE-2021-41773', hint: 'The encoded dots in the 01:41:12 request are the Apache 2.4.49 path traversal bug from 2021.' },
      { id: 'password', label: 'Where was the SSH password?', placeholder: 'path on web-01', answer: '/opt/backup/.env', hint: 'Look at what uid=33 opened eight minutes after getting the shell.' },
      { id: 'pivot', label: 'Which account did they move with?', placeholder: 'username', answer: 'backup_svc', hint: 'Which user logged in to db-01 from web-01?' },
      { id: 'exfil', label: 'Where did the data go?', placeholder: 'IP address', answer: '198.51.100.156', hint: 'Follow the 4.2 GB in the last event.' },
    ],
    mentor: 'Eight minutes after the shell, the web server opened a file in /opt/backup. Why would a web server read that?',
    path: [{ label: 'Internet', detail: 'port scan' }, { label: 'web-01', detail: 'Apache bug' }, { label: '.env file', detail: 'password' }, { label: 'db-01', detail: 'SSH login' }, { label: 'Outside', detail: '4.2 GB' }],
    closing: 'Apache bug, leaked password, second server, stolen data. Now stop it from spreading.',
    next: { label: 'Contain the breach', to: '/practice/incident-response' },
  },
  {
    id: 'invoice-swap', number: '002', title: 'The Invoice Swap', summary: 'A supplier says it never got paid. Finance says it paid yesterday’s invoice.', difficulty: 'Easy', skills: 'Email · identity logs',
    alerts: [
      { severity: 'high', time: '10:05', title: 'Supplier bank details changed', detail: 'erp · Northwind Supplies' },
      { severity: 'medium', time: '08:36', title: 'New inbox rule', detail: 'user=sara' },
      { severity: 'medium', time: '08:31', title: 'Sign-in from a new device', detail: 'user=sara' },
      { severity: 'low', time: '08:11', title: 'Link to a new domain', detail: 'registered 2 days ago' },
    ],
    events: [
      { time: '08:02:10', host: 'idp', source: '10.0.3.21', text: 'Sign-in sara · known laptop · MFA passed' },
      { time: '08:11:32', host: 'mail-gw', source: '198.51.100.41', text: 'Mail to sara: "Shared document" SPF=none link=login.novatech-portal.example' },
      { time: '08:14:05', host: 'proxy', source: '10.0.3.21', text: 'sara GET https://login.novatech-portal.example/signin', danger: true },
      { time: '08:14:50', host: 'proxy', source: '10.0.3.21', text: 'sara POST https://login.novatech-portal.example/signin 302', danger: true },
      { time: '08:31:17', host: 'idp', source: '198.51.100.41', text: 'Sign-in sara · new device · MFA push approved', danger: true },
      { time: '08:36:44', host: 'mail', source: '198.51.100.41', text: 'sara created inbox rule: "invoice" → move to RSS Feeds', danger: true },
      { time: '09:00:00', host: 'mail', source: 'localhost', text: 'Mailbox backup finished, 212 mailboxes' },
      { time: '09:20:12', host: 'mail', source: '198.51.100.41', text: 'sara → finance: "Northwind has a new bank account, please update"', danger: true },
      { time: '10:05:38', host: 'erp', source: '10.0.3.40', text: 'finance changed bank details: Northwind Supplies' },
      { time: '10:40:02', host: 'erp', source: '10.0.3.40', text: 'Payment scheduled: Northwind Supplies EUR 48,200', danger: true },
    ],
    chart: { total: '642', label: 'events this morning', bars: [12,14,11,16,18,15,20,22,34,58,62,30,28,48,66,40,30,26,24,22,20,18,24,26,22,20,30,52,28,24,22,20,24,26,30,34,28,26,24,56,32,28,26,40,84,70,38,30,26,24,22,20,18,20,22,18,16,18,16,14], spikes: [9, 10, 13, 14, 27, 39], peaks: [44, 45], axis: ['08:00', '08:45', '09:30', '10:15', '11:00'] },
    questions: [
      { id: 'domain', label: 'Which fake site took the password?', placeholder: 'domain name', answer: 'login.novatech-portal.example', accept: ['novatech-portal.example'], hint: 'The real company site is novatech.example. Look at the link in the 08:11 email.' },
      { id: 'ip', label: 'Which address did the attacker sign in from?', placeholder: 'IP address', answer: '198.51.100.41', hint: 'Compare the two sign-ins by sara. One is her known laptop.' },
      { id: 'folder', label: 'Where did the rule hide replies about invoices?', placeholder: 'folder name', answer: 'RSS Feeds', accept: ['rss', 'rss feed'], hint: 'Read the inbox rule from 08:36.' },
      { id: 'amount', label: 'How much money was about to leave?', placeholder: 'amount in EUR', answer: '48,200', accept: ['48200', 'eur 48,200', '48.200', 'eur 48200'], hint: 'Look for the scheduled payment in the erp.' },
    ],
    mentor: 'Nobody hacked the payment system. Finance changed the account themselves. What made them believe it was fine?',
    path: [{ label: 'Fake email', detail: 'shared document' }, { label: 'Fake login', detail: 'password' }, { label: 'Mailbox', detail: 'hidden rule' }, { label: 'Finance', detail: 'trusted request' }, { label: 'Payment', detail: 'EUR 48,200' }],
    closing: 'One phone call to the supplier’s known number would have stopped it. Call the bank now: scheduled payments can still be cancelled.',
    next: { label: 'Practise reading a phishing email', to: '/practice/phishing-analysis' },
  },
  {
    id: 'quiet-leaver', number: '003', title: 'The Quiet Leaver', summary: 'Project Atlas turned up at a competitor. Two people opened a lot of its files. Only one did something wrong.', difficulty: 'Hard', skills: 'Insider risk · fair investigation',
    alerts: [
      { severity: 'high', time: '23:05', title: 'Upload blocked by DLP', detail: 'ws-31 · policy=source-code' },
      { severity: 'medium', time: '22:41', title: 'USB storage connected', detail: 'ws-31' },
      { severity: 'medium', time: '22:19', title: 'Unusual number of files read', detail: 'file-01 · /projects/atlas' },
      { severity: 'medium', time: '09:15', title: 'Unusual number of files read', detail: 'file-01 · /projects/atlas' },
    ],
    events: [
      { time: '09:15:20', host: 'file-01', source: '10.0.4.52', text: 't.quinn read 1,210 files in /projects/atlas ticket=CHG-2207 (approved code migration)' },
      { time: '09:58:03', host: 'git-01', source: '10.0.4.52', text: 't.quinn pushed atlas to the company repository ticket=CHG-2207' },
      { time: '16:40:11', host: 'hr-sys', source: '10.0.5.8', text: 'Resignation recorded: r.ellis, last day in two weeks' },
      { time: '22:12:47', host: 'vpn', source: '203.0.113.88', text: 'VPN login r.ellis MFA=passed' },
      { time: '22:19:30', host: 'file-01', source: '10.8.0.31', text: 'r.ellis read 1,940 files in /projects/atlas (normal day: 25)', danger: true },
      { time: '22:41:09', host: 'ws-31', source: '—', text: 'USB storage connected, serial 7C2A-91', danger: true },
      { time: '22:44:52', host: 'ws-31', source: '—', text: '7z.exe created atlas_backup.7z 3.1 GB', danger: true },
      { time: '22:58:15', host: 'ws-31', source: '—', text: 'atlas_backup.7z copied to E:\\ (USB)', danger: true },
      { time: '23:05:33', host: 'ws-31', source: '10.8.0.31', text: 'Upload of atlas_backup.7z to private webmail blocked by DLP', danger: true },
      { time: '23:30:00', host: 'backup-01', source: 'localhost', text: 'Nightly backup of file-01 finished' },
    ],
    chart: { total: '2,018', label: 'events that day', bars: [10,12,14,20,58,54,30,26,24,28,26,24,22,20,24,26,22,20,24,26,28,24,22,20,22,24,26,22,20,18,16,20,14,12,10,9,8,8,9,8,10,9,8,9,10,8,9,8,10,12,18,40,72,86,78,44,20,30,14,10], spikes: [4, 5, 51, 52], peaks: [53, 54], axis: ['09:00', '12:45', '16:30', '20:15', '00:00'] },
    questions: [
      { id: 'account', label: 'Which account took the data?', placeholder: 'username', answer: 'r.ellis', hint: 'Two accounts read many files. Which one also packed and copied them?' },
      { id: 'archive', label: 'What was the archive called?', placeholder: 'file name', answer: 'atlas_backup.7z', hint: 'See what 7z.exe created at 22:44.' },
      { id: 'channel', label: 'How did it leave the building?', placeholder: 'method', answer: 'usb', accept: ['usb drive', 'usb stick', 'usb storage', 'e:', 'e:\\', 'usb device', 'flash drive'], hint: 'The upload was blocked. What happened seven minutes before it?' },
      { id: 'cleared', label: 'Which account has an approved reason?', placeholder: 'username', answer: 't.quinn', hint: 'One of them has a change ticket, CHG-2207.' },
    ],
    mentor: 'Reading many files is not proof. Before you name anyone, look for a normal explanation, and write down why you ruled it out.',
    path: [{ label: 'VPN', detail: '22:12' }, { label: 'file-01', detail: '1,940 files' }, { label: 'Archive', detail: '3.1 GB' }, { label: 'USB', detail: 'copied' }, { label: 'Webmail', detail: 'blocked' }],
    closing: 'The evidence fits one account and clears the other. Do not confront anyone: save the logs and hand the case to HR and legal.',
    next: { label: 'Practise preserving evidence', to: '/practice/digital-forensics-fundamentals' },
  },
]

export const findCase = (id: string | undefined) => cases.find(item => item.id === id)

export function isCaseAnswer(question: CaseQuestion, given: string) {
  const clean = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ').replace(/\.$/, '')
  return clean(given) !== '' && [question.answer, ...(question.accept ?? [])].some(item => clean(item) === clean(given))
}
