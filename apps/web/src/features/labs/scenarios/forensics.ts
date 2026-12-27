export const ACQ_HASH = '8c47e1f0b2d9a6c35e7f14b0d2a99f3c1e6b7a8d4c2f0e9b1a3d5c7e9f0b9a21'

export const timelineRows = [
  { id: 'tl-1', time: '2026-11-29 01:41:15', action: 'Created', path: '/var/www/html/uploads/s.php' },
  { id: 'tl-2', time: '2026-11-29 01:57:40', action: 'Accessed', path: '/home/backup_svc/.ssh/known_hosts' },
  { id: 'tl-3', time: '2026-11-29 02:13:58', action: 'Created', path: '/tmp/.cache/db_dump.tar.gz' },
  { id: 'tl-4', time: '2026-11-29 03:42:05', action: 'Modified', path: '/var/log/auth.log' },
  { id: 'tl-5', time: '2026-11-28 23:00:00', action: 'Modified', path: '/etc/cron.daily/logrotate' },
]

export const statements = [
  { id: 's1', text: 'auth.log was modified at 03:42:05 UTC.', kind: 'observation' },
  { id: 's2', text: 'The attacker tried to cover their tracks.', kind: 'conclusion' },
  { id: 's3', text: 's.php was created one second before httpd spawned /bin/sh.', kind: 'observation' },
  { id: 's4', text: 's.php is the web shell used for initial access.', kind: 'conclusion' },
] as const

export const processes = [
  { id: 'proc-4', pid: 4, ppid: 0, name: 'System', note: '' },
  { id: 'proc-612', pid: 612, ppid: 4, name: 'smss.exe', note: '' },
  { id: 'proc-780', pid: 780, ppid: 612, name: 'winlogon.exe', note: '' },
  { id: 'proc-2244', pid: 2244, ppid: 780, name: 'explorer.exe', note: '' },
  { id: 'proc-3880', pid: 3880, ppid: 2244, name: 'WINWORD.EXE', note: 'invoice_dec.docm' },
  { id: 'proc-4120', pid: 4120, ppid: 3880, name: 'powershell.exe', note: '-nop -w hidden -enc …' },
  { id: 'proc-5012', pid: 5012, ppid: 2244, name: 'chrome.exe', note: '' },
]

export const connections = [
  { id: 'conn-1', local: '10.0.4.14:49702', remote: '192.0.2.110:443', state: 'ESTABLISHED', pid: 5012 },
  { id: 'conn-2', local: '10.0.4.14:445', remote: '0.0.0.0:0', state: 'LISTENING', pid: 4 },
  { id: 'conn-3', local: '10.0.4.14:49733', remote: '198.51.100.77:8443', state: 'ESTABLISHED', pid: 4120 },
  { id: 'conn-4', local: '10.0.4.14:49710', remote: '10.0.0.10:389', state: 'ESTABLISHED', pid: 780 },
]

export const malfindRows = [
  { id: 'mal-1', pid: 5012, process: 'chrome.exe', address: '0x1f0000', protection: 'PAGE_EXECUTE_READ', header: '48 89 5c 24 (JIT code)' },
  { id: 'mal-2', pid: 4120, process: 'powershell.exe', address: '0x2a40000', protection: 'PAGE_EXECUTE_READWRITE', header: '4d 5a 90 00 (MZ)' },
  { id: 'mal-3', pid: 2244, process: 'explorer.exe', address: '0x7ff6000', protection: 'PAGE_READWRITE', header: '00 00 00 00' },
]

export const streams = [
  { id: 'stream-1', proto: 'DNS', peer: '10.0.0.10:53', bytes: '1.2 KB', body: 'Standard queries for corp.local, updates.vendor.example, x7f3k9q2.badcdn.example' },
  { id: 'stream-2', proto: 'HTTP', peer: '198.51.100.77:80', bytes: '38.4 MB', body: 'POST /upload.php HTTP/1.1\nHost: 198.51.100.77\nUser-Agent: curl/7.88.1\nContent-Type: application/octet-stream\nContent-Length: 40265318\n\n[binary: 1f 8b 08 00 … gzip data: db_dump.tar.gz]' },
  { id: 'stream-3', proto: 'TLS', peer: '192.0.2.110:443', bytes: '220 KB', body: 'TLS 1.3 · SNI www.search.example · encrypted application data' },
]

export const dnsRows = [
  { id: 'dns-1', query: 'corp.local', answer: '10.0.0.10' },
  { id: 'dns-2', query: 'updates.vendor.example', answer: '192.0.2.50' },
  { id: 'dns-3', query: 'x7f3k9q2.badcdn.example', answer: '198.51.100.77' },
]

export const httpRows = [
  { id: 'http-get', method: 'GET', uri: '/s', size: '1.1 KB', note: 'stager download' },
  { id: 'http-post', method: 'POST', uri: '/upload.php', size: '38.4 MB', note: 'octet-stream' },
  { id: 'http-beacon', method: 'GET', uri: '/favicon.ico', size: '0.4 KB', note: '' },
]

export const correctFlags = new Set(['tl-4', 'proc-4120', 'conn-3', 'mal-2', 'dns-3', 'http-post'])

export const flagExplanations: Record<string, string> = {
  'tl-4': 'Modified 32 minutes after acquisition: the live system was touched after imaging. Record it and question its integrity.',
  'proc-4120': 'WINWORD.EXE spawning hidden, encoded PowerShell is a macro-dropper pattern.',
  'conn-3': 'PID 4120 holds an outbound session to 198.51.100.77:8443, likely command and control.',
  'mal-2': 'RWX memory starting with MZ inside powershell.exe means a PE was injected.',
  'dns-3': 'A random-looking subdomain resolving to the exfil host is a strong IOC.',
  'http-post': 'A 38 MB POST of gzip data matches db_dump.tar.gz on disk: this is the exfiltration.',
}
