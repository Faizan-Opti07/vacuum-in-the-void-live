import assert from 'node:assert/strict'
import { test } from 'node:test'
import { labTasks } from '@/features/labs/catalog/labTasks'
import { labs } from '@/features/labs/catalog/labs'
import { createLinux } from '@/features/labs/terminal/linux'
import { createPack } from '@/features/labs/terminal/packs'
import { createLiveFirewall } from '@/features/labs/terminal/packs/liveFirewall'
import { createTarget } from '@/features/labs/terminal/packs/target'
import { runLine, type Shell } from '@/features/labs/terminal/shell'
import { wallIsRight } from '@/features/labs/scenarios/liveWall'
import { SAMPLE_HASH } from '@/features/labs/scenarios/malware'

/** One full solution per room, typed the way a learner would. The task hints give the same commands. */
const solutions: Record<string, string[]> = {
  'pentest-foundations': ['cat scope.txt', 'roe sign', 'curl -i http://training.local/robots.txt', 'curl -b "role=admin" http://training.local/admin', 'report access --fix authz'],
  'web-pentest': ['curl -i http://training.local/admin', 'cat session.txt', 'curl -b "session=student-7" http://training.local/api/users/1', 'report idor --fix ownership'],
  'owasp-top-ten': [`curl "http://training.local/search?q=' OR '1'='1"`, 'curl "http://training.local/search?q=<script>alert(1)</script>"', 'report sqli --fix params'],
  'network-enumeration': ['nmap -sn 10.10.24.0/24', 'nmap -sV 10.10.24.18', 'nc -nv 10.10.24.18 21', 'searchsploit vsftpd 2.3.4', 'finding add "vsftpd 2.3.4 on 10.10.24.18:21"'],
  'build-a-dmz': ['zone set web-01 dmz', 'fw list', 'fw test web-01 db-01 22', 'fw set 2 deny', 'fw set 3 deny', 'fw simulate'],
  'subnetting-lab': ['ipcalc 192.168.10.77/26', 'answer q1 192.168.10.64', 'answer q2 192.168.10.127', 'subnet split 10.0.0.0/24 4', 'answer q3 10.0.0.128/26'],
  'soc-fundamentals': ['logs --severity CRITICAL', 'show e6', 'verdict e6 tp', 'pin e1', 'pin e3', 'pin e6', 'timeline'],
  'siem-log-analysis': ['grep -i backup_svc events.log', 'logs --host web-01', 'pin e2', 'pin e3', 'pin e4'],
  'threat-hunting': ['hypothesis', 'hypothesis choose 2', 'grep -i powershell events.log', 'show e5', 'detect create e5'],
  'incident-response': ['pin e1', 'pin e3', 'pin e6', 'contain isolate db-01', 'contain disable-account backup_svc'],
  'digital-forensics-fundamentals': ['cat acquisition.txt', 'sha256sum disk-image.E01', 'cat timeline.csv | grep Modified', 'flag tl-4', 'classify s1 observation', 'classify s2 conclusion', 'classify s3 observation', 'classify s4 conclusion'],
  'memory-forensics': ['vol -f memory.raw windows.pstree', 'flag proc-4120', 'vol -f memory.raw windows.netscan', 'flag conn-3', 'vol -f memory.raw windows.malfind', 'flag mal-2'],
  'network-forensics': ['tshark -r capture.pcap -q -z conv,ip', 'tshark -r capture.pcap -q -z follow,tcp,ascii,1', 'tshark -r capture.pcap -Y dns', 'flag dns-3', 'tshark -r capture.pcap -Y http.request', 'flag http-post'],
  'cloud-security-basics': [],
  'malware-triage': ['sha256sum invoice.exe', `vt lookup ${SAMPLE_HASH}`, 'strings invoice.exe', 'ioc add 3', 'ioc add 5', 'ioc add 7', 'sandbox run invoice.exe', 'summary 2'],
}
// The cloud commands are long, so they come straight from the hints.
solutions['cloud-security-basics'] = labTasks['cloud-security-basics'].flatMap(task => (task.shell ?? '').split(', then '))

for (const lab of labs) {
  const pack = createPack(lab)
  if (!pack) continue
  test(`${lab.slug} can be finished in the terminal`, () => {
    assert.ok(solutions[lab.slug]?.length, 'add a solution for this lab')
    const events = new Set<string>()
    const output: string[] = []
    for (const command of solutions[lab.slug]) output.push(`$ ${command}`, ...runLine(pack, command, event => events.add(event)).map(line => line.text))
    for (const task of labTasks[lab.slug]) assert.ok(events.has(task.event), `"${task.title}" did not complete (${task.event})\n${output.join('\n')}`)
  })
}

const linux: Record<string, string[]> = {
  'linux-fundamentals': ['ls -la', 'chmod 600 notes.txt', 'cd projects', 'find /home/student -name flag.txt', 'cat .recon/flag.txt'],
  'linux-mastery': ['systemctl status nginx', 'systemctl start nginx', 'systemctl enable nginx', 'df -h', 'cat scripts/cleanup.sh', 'bash scripts/cleanup.sh'],
  'linux-privilege-escalation': ['sudo -l', 'find / -perm -4000 2>/dev/null', 'cat /etc/crontab'],
  'active-directory-basics': ['net user /domain', 'klist', 'net accounts /domain'],
}

for (const lab of labs.filter(item => item.workspace === 'terminal')) {
  test(`${lab.slug} can be finished, and gives two learners the same answers`, () => {
    const events = new Set<string>()
    const play = () => { const shell = createLinux(lab); return linux[lab.slug].map(line => [shell.prompt(), ...shell.run(line, event => events.add(event), []).map(item => item.text)]) }
    const output = play()
    for (const task of labTasks[lab.slug]) assert.ok(events.has(task.event), `"${task.title}" did not complete (${task.event})\n${output.flat().join('\n')}`)
    assert.deepEqual(play(), output)
  })
}

test('odd input never stops the Linux machine', () => {
  const shell = createLinux(labs.find(item => item.workspace === 'terminal')!)
  const slow = `find / -name ${'*a'.repeat(200)}b`
  for (const line of ['systemctl start constructor', 'cd __proto__', 'cat constructor', '| | |', 'sudo sudo sudo ls', '"', 'chmod 777 toString', slow]) {
    const started = Date.now()
    for (const item of shell.run(line, () => undefined, [])) assert.equal(typeof item.text, 'string', line)
    assert.ok(Date.now() - started < 1000, `${line.slice(0, 30)} took ${Date.now() - started} ms`)
  }
})

/** The live labs: one machine that both the board and the terminal use. */
const liveLabs: Record<string, { create: () => Shell; lines: string[] }> = {
  'metasploitable-2': { create: () => createTarget().shell, lines: ['cat scope.txt', 'nmap -sV 10.10.24.66', 'msfconsole', 'search vsftpd', 'use 0', 'set RHOSTS 10.10.24.66', 'check', 'run', 'id', 'cat /root/proof.txt', 'exit', 'exit', 'fix 21 b', 'fix 445 a', 'fix 1524 c', 'fix 3632 a', 'fix 6667 b', 'nmap -sV 10.10.24.66', 'report'] },
  'live-firewall': { create: () => createLiveFirewall().shell, lines: ['log', 'ufw insert 1 allow from 10.0.9.5 to 10.0.1.10 port 22', 'ufw deny 22', 'ufw insert 1 deny from 192.0.2.50', 'ufw default deny', 'ufw allow 443/tcp', 'ufw allow from 10.0.1.10 to 10.0.2.20 port 5432', 'ufw status numbered', 'test'] },
}
for (const [slug, { create, lines }] of Object.entries(liveLabs)) {
  test(`${slug} can be finished, and gives two learners the same answers`, () => {
    const events = new Set<string>()
    const play = () => { const shell = create(); return lines.map(line => [shell.prompt(), ...shell.run(line, event => events.add(event), []).map(item => item.text)]) }
    const output = play()
    for (const task of labTasks[slug]) assert.ok(events.has(task.event), `"${task.title}" did not complete (${task.event})\n${output.flat().join('\n')}`)
    assert.deepEqual(play(), output)
  })
  test(`odd input never stops ${slug}`, () => {
    const shell = create()
    for (const line of ['ufw', 'ufw insert', 'ufw insert 99 allow 1', 'ufw allow from', 'ufw allow from 999.1.1.1', 'ufw allow 0', 'ufw deny from any to any port 70000', 'ufw delete 9', 'ufw delete allow', 'move 1 up', 'sudo', 'nmap', 'nmap -p', 'nc 10.10.24.66 constructor', 'fix __proto__', 'fix 21 ab', 'msfconsole', 'use 99', 'set', 'run', 'show', '|', '"']) {
      for (const item of shell.run(line, () => undefined, [])) assert.equal(typeof item.text, 'string', line)
    }
  })
}

test('the practice target keeps to the rules of engagement', () => {
  const { shell, target } = createTarget()
  const events: string[] = []
  const type = (line: string) => shell.run(line, event => events.push(event), []).map(item => item.text).join('\n')
  assert.match(type('nmap -sV 10.10.24.67'), /not in scope/)
  assert.ok(events.includes('scope:violation') && !target.scanned)
  for (const line of ['msfconsole', 'use 0', 'set RHOSTS 10.10.24.66']) type(line)
  assert.match(type('run'), /rules of engagement/, 'no session before the rules are read')
  type('cat scope.txt')
  assert.match(type('run'), /session 1 opened/)
  for (const line of ['rm -rf /', 'useradd me', 'cat /etc/shadow', 'wget x']) assert.match(type(line), /outside the rules|Not needed/, line)
  assert.ok(!events.includes('target:proof'))
  for (const line of ['cat /root/proof.txt', 'exit', 'fix 21 a']) type(line)
  assert.ok(!target.fixed.has(21), 'hiding the version is no fix')
  type('fix 21 b')
  assert.match(type('run'), /no session was created/)
  type('restore')
  assert.match(type('run'), /session 1 opened/, 'a learner who fixed first can still prove it')
  type('exit')
  type('fix 21 b')
  assert.match(type('nmap -sV 10.10.24.66'), /1524/)
  assert.ok(!events.includes('target:hardened'), 'four services are still weak')
})

test('the live firewall reads rules from the top and needs every kind of traffic to be right', () => {
  const { shell, wall } = createLiveFirewall()
  const events = new Set<string>()
  const type = (line: string) => shell.run(line, event => events.add(event), []).map(item => item.text).join('\n')
  type('ufw deny 22')
  type('ufw allow from 10.0.9.5 to 10.0.1.10 port 22')
  assert.ok(!events.has('wall:ssh'), 'the admin is stopped by the rule above')
  type('move 2 up')
  assert.ok(events.has('wall:ssh'))
  type('ufw insert 1 deny 443')
  assert.ok(!events.has('wall:flood'), 'customers are locked out too')
  type('ufw delete 1')
  type('ufw insert 1 deny from 192.0.2.0/24')
  assert.ok(events.has('wall:flood'))
  assert.match(type('test'), /Not right yet/)
  type('ufw default deny')
  assert.ok(!wallIsRight(wall), 'the shop needs its own rule now')
  for (const line of ['ufw allow 443', 'ufw allow from 10.0.1.10 to 10.0.2.20 port 5432']) type(line)
  assert.ok(wallIsRight(wall))
})
