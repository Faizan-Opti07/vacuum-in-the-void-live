/** Simulated PC-to-PC attack: attacker laptop → victim office PC. Nothing leaves the browser. */
export const ATTACKER_IP = '10.10.24.5'
export const VICTIM_IP = '10.10.24.18'

export type VictimStatus = 'healthy' | 'scanned' | 'compromised' | 'stolen' | 'protected'
export interface Defenses { patch: boolean; firewall: boolean; ids: boolean }
export const NO_DEFENSES: Defenses = { patch: false, firewall: false, ids: false }

export type PacketKind = 'probe' | 'reply' | 'exploit' | 'data'
export interface PacketSpec { dir: 'out' | 'in'; label: string; kind: PacketKind; delay: number; blocked?: boolean }
export interface VictimNote { text: string; tone?: 'alert' | 'bad' | 'ok' }
export interface Outcome { packets: PacketSpec[]; output: string; victim: VictimNote[]; status?: VictimStatus; ok: boolean; blockedBy?: string }

export interface AttackStep {
  title: string
  plain: string
  command: string
  match: RegExp
  happened: string
  defend: string
}

export const attackSteps: AttackStep[] = [
  {
    title: 'Find the computer', command: `ping ${VICTIM_IP}`, match: /^ping\b/,
    plain: 'Send a tiny "are you there?" message to the target PC.',
    happened: 'The PC answered every ping, so the attacker now knows it is switched on and reachable.',
    defend: 'Firewalls can ignore pings, but attackers have other ways to find machines, so this alone is not enough.',
  },
  {
    title: 'Check which doors are open', command: `nmap -sV ${VICTIM_IP}`, match: /^nmap\b/,
    plain: 'A port scan knocks on many "doors" (ports). Each open door is a program waiting for visitors.',
    happened: 'Ports 21 (file sharing), 22 (remote login) and 80 (website) are open. Every open port is a possible way in.',
    defend: 'An intrusion detection system (IDS) notices one computer touching many ports in a second.',
  },
  {
    title: 'Read the name tag', command: `nc ${VICTIM_IP} 21`, match: /^(nc|netcat|ftp)\b/,
    plain: 'Connect to the file-sharing door and read its welcome message.',
    happened: 'The welcome message gives away the exact software: vsFTPd 2.3.4. Anyone can look up this version online.',
    defend: 'Keep software up to date so the version an attacker sees has no known holes.',
  },
  {
    title: 'Break in', command: `exploit vsftpd ${VICTIM_IP}`, match: /^exploit\b/,
    plain: 'vsFTPd 2.3.4 shipped with a hidden backdoor. A username ending in :) secretly opens a door on port 6200.',
    happened: 'The backdoor opened and handed the attacker a command line on the victim PC. The PC is now hacked.',
    defend: 'Patching the software removes the backdoor. A firewall that blocks port 21 from outside also stops it.',
  },
  {
    title: 'Look around as the boss', command: 'whoami', match: /^(whoami|id|cat)\b/,
    plain: 'Run commands on the victim PC to see how much power you have.',
    happened: 'The answer is "root": the most powerful account. The attacker can read passwords, install anything and delete anything.',
    defend: 'Services should never run as root. Then a break-in only gives limited power.',
  },
  {
    title: 'Steal the data', command: 'download salary.xlsx', match: /^(download|get|scp)\b/,
    plain: 'Copy a private file from the victim PC back to the attacker laptop.',
    happened: 'salary.xlsx travelled from the victim to the attacker. Copying data out like this is called exfiltration.',
    defend: 'An IDS can flag large or unusual uploads, and encryption makes stolen files useless.',
  },
]

const firewallBlock = (label: string): Outcome => ({
  ok: false, blockedBy: 'Firewall',
  packets: [{ dir: 'out', label, kind: 'exploit', delay: 0, blocked: true }],
  output: `nc: connect to ${VICTIM_IP} port 21: Connection timed out\nThe firewall dropped the packet before it reached the PC.`,
  victim: [{ text: `Firewall dropped a connection to port 21 from ${ATTACKER_IP}`, tone: 'ok' }],
})

function scan(d: Defenses): Outcome {
  const ports = [21, 22, 80, 443, 3389]
  const open = [21, 22, 80]
  const packets: PacketSpec[] = ports.map((port, index) => ({ dir: 'out', label: `:${port}`, kind: 'probe', delay: index * 0.18, blocked: d.firewall && port === 21 }))
  open.filter(port => !(d.firewall && port === 21)).forEach((port, index) => packets.push({ dir: 'in', label: `:${port} open`, kind: 'reply', delay: 1 + index * 0.2 }))
  const ftp = d.firewall ? '21/tcp    filtered  ftp' : `21/tcp    open      ftp      vsftpd ${d.patch ? '3.0.5' : '2.3.4'}`
  return {
    ok: true, status: 'scanned', packets,
    output: `PORT      STATE     SERVICE  VERSION\n${ftp}\n22/tcp    open      ssh      OpenSSH 8.2\n80/tcp    open      http     Apache 2.4.41\n443/tcp   closed    https\n3389/tcp  closed    rdp`,
    victim: [d.ids ? { text: `IDS ALERT: port scan from ${ATTACKER_IP} (5 ports in 1 second)`, tone: 'alert' } : { text: '5 connection attempts in 1 second. Nobody is watching the logs.' }],
  }
}

function exploit(d: Defenses): Outcome {
  if (d.firewall) return firewallBlock('USER hacker:)')
  if (d.patch) {
    return {
      ok: false, blockedBy: 'Patch',
      packets: [{ dir: 'out', label: 'USER hacker:)', kind: 'exploit', delay: 0 }, { dir: 'in', label: '530 denied', kind: 'reply', delay: 1 }],
      output: 'Sending backdoor trigger…\n530 Login incorrect\nPort 6200 never opened. Exploit FAILED: the server is patched.',
      victim: [d.ids ? { text: 'IDS ALERT: backdoor trigger in an FTP login (failed, server is patched)', tone: 'alert' } : { text: 'Failed FTP login for user "hacker:)"', tone: 'ok' }],
    }
  }
  const victim: VictimNote[] = []
  if (d.ids) victim.push({ text: `IDS ALERT: vsftpd backdoor signature from ${ATTACKER_IP}`, tone: 'alert' })
  victim.push({ text: 'New hidden listener on port 6200, started by the FTP service', tone: 'bad' })
  return {
    ok: true, status: 'compromised', victim,
    packets: [
      { dir: 'out', label: 'USER hacker:)', kind: 'exploit', delay: 0 },
      { dir: 'out', label: 'connect :6200', kind: 'exploit', delay: 1.2 },
      { dir: 'in', label: 'root shell', kind: 'exploit', delay: 2.2 },
    ],
    output: 'Sending backdoor trigger (username ending in ":)")…\nBackdoor opened on port 6200\nConnected. You have a command line on 10.10.24.18.',
  }
}

/** Result of running one attack step against the given defenses. */
export function runAttackStep(index: number, d: Defenses): Outcome {
  switch (index) {
    case 0: return {
      ok: true,
      packets: [0, 1, 2].flatMap((i): PacketSpec[] => [
        { dir: 'out', label: 'ping', kind: 'probe', delay: i * 0.35 },
        { dir: 'in', label: 'pong', kind: 'reply', delay: 0.9 + i * 0.35 },
      ]),
      output: `PING ${VICTIM_IP}\n64 bytes from ${VICTIM_IP}: time=0.41 ms\n64 bytes from ${VICTIM_IP}: time=0.39 ms\n64 bytes from ${VICTIM_IP}: time=0.40 ms\n3 sent, 3 received. The PC is online.`,
      victim: [{ text: `Answered 3 pings from ${ATTACKER_IP}` }],
    }
    case 1: return scan(d)
    case 2:
      if (d.firewall) return firewallBlock('hello :21')
      return {
        ok: true,
        packets: [{ dir: 'out', label: 'hello :21', kind: 'probe', delay: 0 }, { dir: 'in', label: '220 banner', kind: 'reply', delay: 0.9 }],
        output: `220 (vsFTPd ${d.patch ? '3.0.5' : '2.3.4'})\n${d.patch ? 'This version has no known backdoor.' : 'vsFTPd 2.3.4 is famous: it shipped with a hidden backdoor (CVE-2011-2523).'}`,
        victim: [{ text: `FTP connection from ${ATTACKER_IP} (closed after greeting)` }],
      }
    case 3: return exploit(d)
    case 4: return {
      ok: true, status: 'compromised',
      packets: [
        { dir: 'out', label: 'whoami', kind: 'exploit', delay: 0 },
        { dir: 'in', label: 'root', kind: 'reply', delay: 0.9 },
        { dir: 'out', label: 'cat /etc/shadow', kind: 'exploit', delay: 1.3 },
        { dir: 'in', label: 'password hashes', kind: 'data', delay: 2.2 },
      ],
      output: 'root\n$ cat /etc/shadow\nroot:$6$Qe1k…:19700:0:99999:7:::\nali:$6$Zx9p…:19701:0:99999:7:::\nFull control: password hashes, programs, files. Everything.',
      victim: [{ text: 'Unknown shell running as root: whoami, cat /etc/shadow', tone: 'bad' }],
    }
    default: return {
      ok: true, status: 'stolen',
      packets: [
        { dir: 'out', label: 'download', kind: 'exploit', delay: 0 },
        ...[0, 1, 2, 3, 4].map((i): PacketSpec => ({ dir: 'in', label: i === 0 ? 'salary.xlsx' : '', kind: 'data', delay: 0.9 + i * 0.22 })),
      ],
      output: 'Downloading /home/ali/Documents/salary.xlsx…\n[##########] 2.4 MB in 3 s\nData stolen. This is called exfiltration.',
      victim: [d.ids ? { text: `IDS ALERT: 2.4 MB sent to ${ATTACKER_IP} through a backdoor`, tone: 'alert' } : { text: 'salary.xlsx was read and sent out of the PC', tone: 'bad' }],
    }
  }
}

export const defenseOptions: Array<{ id: keyof Defenses; title: string; plain: string; stops: string }> = [
  { id: 'patch', title: 'Update the FTP software', plain: 'Upgrade vsFTPd 2.3.4 to 3.0.5, which has no backdoor.', stops: 'Stops step 4 (Break in)' },
  { id: 'firewall', title: 'Firewall: block port 21 from outside', plain: 'Outside computers can no longer reach the file-sharing door.', stops: 'Stops step 3 (Read the name tag)' },
  { id: 'ids', title: 'Turn on intrusion detection', plain: 'Watches traffic and raises alerts. It warns you but does not block.', stops: 'Alerts only' },
]
