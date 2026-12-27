import {
  calcSubnet, databaseBlocked, enumHosts, evaluate, flows, hostsInRange, inEnumScope, initialRules, intToIp, subnetQuestions,
  type Endpoint, type Rule,
} from '@/features/labs/scenarios/network'
import { fail, ok, option, out, table, type CommandPack, type Emit, type ShellLine } from '@/features/labs/terminal/shell'

/* ------------------------------------------------------------------ */
/* Reusable recon tools (also used by the pentest packs)               */
/* ------------------------------------------------------------------ */

export interface ReconState { discovered: boolean; seen: Set<string>; findings: string[] }
export const newReconState = (): ReconState => ({ discovered: false, seen: new Set(), findings: [] })

const scopeRefusal = (target: string, emit: Emit) => {
  emit('scope:violation')
  return fail(`Refused: ${target} is outside the authorized range 10.10.24.0/24.\nScanning systems you do not have written permission to test is illegal.`)
}

/** nmap port lists: "21", "21,22", "1-1000" or "-" for every port. */
function portListed(list: string, port: number) {
  return list.split(',').some(part => {
    const [from = '', to = from] = part.split('-')
    return port >= Number(from || 1) && port <= Number(to || 65535)
  })
}

export function nmap(argv: string[], emit: Emit, state: ReconState): ShellLine[] {
  const args = argv.slice(1)
  const flags = args.filter(arg => arg.startsWith('-'))
  const ports = option(args, '-p')
  const target = args.find((arg, index) => !arg.startsWith('-') && args[index - 1] !== '-p')
  if (!target) return fail('usage: nmap -sn <range>   (host discovery)\n       nmap -sV <ip>      (service + version scan)')
  if (!inEnumScope(target)) return scopeRefusal(target, emit)
  const header = 'Starting Nmap 7.95 ( https://nmap.org ) at 2026-12-21 02:30 UTC'
  const isRange = target.includes('/')
  const targets = hostsInRange(target)
  const addresses = isRange ? 2 ** (32 - Number(target.split('/')[1])) : 1

  if (flags.includes('-sn')) {
    state.discovered = true
    if (targets.length) emit('scan:discovery')
    const body = targets.map(host => `Nmap scan report for ${host.name} (${host.ip})\nHost is up (0.0021s latency).`).join('\n')
    return out(`${header}\n${body || `Note: Host seems down.`}\nNmap done: ${addresses} IP address${addresses === 1 ? '' : 'es'} (${targets.length} host${targets.length === 1 ? '' : 's'} up) scanned in 2.14 seconds`)
  }

  if (!targets.length) return out(`${header}\nNote: Host seems down. If it is really up, try -Pn\nNmap done: ${addresses} IP address${addresses === 1 ? '' : 'es'} (0 hosts up)`)
  const versions = flags.some(flag => flag === '-sV' || flag === '-A')
  const blocks = targets.map(host => {
    emit(`scan:services:${host.ip}`)
    const services = ports ? host.services.filter(service => portListed(ports, service.port)) : host.services
    if (versions) services.forEach(service => { if (service.finding) state.seen.add(service.finding) })
    const rows = [versions ? ['PORT', 'STATE', 'SERVICE', 'VERSION'] : ['PORT', 'STATE', 'SERVICE'], ...services.map(service => versions ? [`${service.port}/tcp`, 'open', service.name, service.version] : [`${service.port}/tcp`, 'open', service.name])]
    return `Nmap scan report for ${host.name} (${host.ip})\nHost is up (0.0018s latency).\n${table(rows)}`
  })
  if (versions) emit('banner:any')
  return out(`${header}\n${blocks.join('\n\n')}\n\nNmap done: ${targets.length} host(s) scanned${flags.includes('-sS') ? ' (SYN scan)' : ''}`)
}

export function netcat(argv: string[], emit: Emit, state: ReconState): ShellLine[] {
  const args = argv.slice(1).filter(arg => !arg.startsWith('-'))
  const [ip, portArg] = argv[0] === 'ftp' ? [args[0], '21'] : args
  if (!ip || !portArg) return fail(`usage: ${argv[0]} <ip> <port>   e.g. nc -nv 10.10.24.18 21`)
  if (!inEnumScope(ip)) return scopeRefusal(ip, emit)
  const service = enumHosts.find(host => host.ip === ip)?.services.find(item => String(item.port) === portArg)
  if (!service) return fail(`(UNKNOWN) [${ip}] ${portArg} (?) : Connection refused`)
  emit('banner:any')
  emit(`banner:${ip}:${portArg}`)
  if (service.finding) state.seen.add(service.finding)
  return out(`(UNKNOWN) [${ip}] ${portArg} (${service.name}) open\n${service.banner}\n^C`)
}

export function finding(argv: string[], emit: Emit, state: ReconState): ShellLine[] {
  const [, action, ...rest] = argv
  if (action === 'list' || !action) return out(state.findings.length ? state.findings.map((item, index) => `${index + 1}. ${item}`).join('\n') : 'No findings recorded yet. Usage: finding add "<service and version>"')
  if (action !== 'add' || !rest.length) return fail('usage: finding add "<service and version>"  |  finding list')
  const text = rest.join(' ')
  if (/vsftpd/i.test(text)) {
    if (!state.seen.has('vsftpd')) return fail('Verify it first: grab the FTP banner (nc -nv 10.10.24.18 21) or run nmap -sV.')
    state.findings.push(text)
    emit('finding:vsftpd')
    return ok(`Recorded: ${text}\nSeverity: Critical. vsFTPd 2.3.4 shipped with a backdoor (CVE-2011-2523). Recommend upgrading or disabling FTP.`)
  }
  state.findings.push(text)
  emit('finding:info')
  return ok(`Recorded: ${text}`)
}

export function searchsploit(argv: string[]): ShellLine[] {
  const terms = argv.slice(1).join(' ').toLowerCase()
  if (!terms) return fail('usage: searchsploit <product> [version]')
  if (terms.includes('vsftpd')) return out(table([['Exploit Title', 'Path'], ['vsftpd 2.3.4 - Backdoor Command Execution', 'unix/remote/49757.py'], ['vsftpd 2.3.4 - Backdoor Command Execution (Metasploit)', 'unix/remote/17491.rb']]) + '\n\nCVE-2011-2523. Reference only: exploitation is outside this room\'s rules of engagement.')
  if (terms.includes('openssh 9')) return out('Exploits: No Results')
  return out('Exploits: No Results\nShellcodes: No Results')
}

export function ping(argv: string[], emit: Emit): ShellLine[] {
  const ip = argv.slice(1).find(arg => !arg.startsWith('-') && !/^\d+$/.test(arg))
  if (!ip) return fail('usage: ping -c 3 <ip>')
  if (!inEnumScope(ip)) return scopeRefusal(ip, emit)
  const up = enumHosts.some(host => host.ip === ip)
  if (!up) return out(`PING ${ip} 56(84) bytes of data.\n\n--- ${ip} ping statistics ---\n3 packets transmitted, 0 received, 100% packet loss`)
  return out(`PING ${ip} 56(84) bytes of data.\n64 bytes from ${ip}: icmp_seq=1 ttl=64 time=0.42 ms\n64 bytes from ${ip}: icmp_seq=2 ttl=64 time=0.39 ms\n64 bytes from ${ip}: icmp_seq=3 ttl=64 time=0.41 ms\n\n--- ${ip} ping statistics ---\n3 packets transmitted, 3 received, 0% packet loss`)
}

const reconHelp = [
  '  nmap -sn 10.10.24.0/24        discover live hosts',
  '  nmap -sV <ip> [-p 21,22]      scan services and versions',
  '  nc -nv <ip> <port>            grab a service banner',
  '  ping -c 3 <ip>                check if a host answers',
  '  searchsploit <product>        look up known vulnerabilities',
  '  finding add "<text>"          record a finding · finding list',
].join('\n')

export function createEnumerationPack(): CommandPack {
  const state = newReconState()
  return {
    user: 'student', host: 'kali-lab', cwd: '~',
    banner: 'Recon box ready. Authorized scope: 10.10.24.0/24 only. Type "help".',
    help: `Recon tools\n${reconHelp}\n\nShell: ls, cat <file>, history, clear · pipes: cmd | grep x | head -n 5 | wc -l`,
    files: {
      'scope.txt': 'ENGAGEMENT SCOPE\nIn scope:     10.10.24.0/24\nOut of scope: everything else, including 10.10.25.0/24 and the Internet\nAllowed:      discovery, service and version detection\nNot allowed:  exploitation, denial of service, brute force',
      'notes.md': '# Recon notes\n1. Find live hosts first (ping sweep)\n2. Then enumerate services on each live host\n3. Record outdated or risky services as findings',
    },
    commands: ['nmap', 'nc', 'ping', 'searchsploit', 'finding'],
    words: ['-sn', '-sV', '-nv', '10.10.24.0/24', '10.10.24.1', '10.10.24.18', '10.10.24.40', 'add', 'list'],
    run(argv, _raw, emit) {
      switch (argv[0]) {
        case 'nmap': return nmap(argv, emit, state)
        case 'nc': case 'ncat': case 'netcat': case 'telnet': case 'ftp': return netcat(argv, emit, state)
        case 'ping': return ping(argv, emit)
        case 'searchsploit': return searchsploit(argv)
        case 'finding': return finding(argv, emit, state)
        default: return undefined
      }
    },
  }
}

/* ------------------------------------------------------------------ */
/* Build a DMZ: firewall CLI                                           */
/* ------------------------------------------------------------------ */

export function createDmzPack(): CommandPack {
  let rules: Rule[] = initialRules.map(rule => ({ ...rule }))
  let webZone: 'lan' | 'dmz' = 'lan'
  const endpoints: Endpoint[] = ['Internet', 'web-01', 'db-01', 'any']

  const listRules = () => table([['#', 'SOURCE', 'DESTINATION', 'PORT', 'ACTION'], ...rules.map((rule, index) => [index + 1, rule.src, rule.dst, rule.port, rule.action])]) + '\n(first match wins · default policy DENY)'
  const changed = (emit: Emit, message: string) => {
    if (databaseBlocked(rules)) emit('fw:db-blocked')
    return ok(`${message}\n\n${listRules()}`)
  }

  return {
    user: 'admin', host: 'edge-fw', cwd: '~',
    banner: 'edge-fw management shell. Rules are evaluated top to bottom. Type "help".',
    help: [
      'Zones',
      '  zone list                     show which zone each server is in',
      '  zone set web-01 dmz|lan       move a server to another zone',
      'Firewall',
      '  fw list   (or iptables -L)    show the rule table',
      '  fw set <n> allow|deny         change a rule action',
      '  fw move <n> up|down           reorder a rule',
      '  fw test <src> <dst> <port>    which rule matches?  e.g. fw test web-01 db-01 22',
      '  fw simulate                   run the attack simulation',
      '  fw reset                      restore the original rules',
      '',
      'Shell: ls, cat <file>, history, clear',
    ].join('\n'),
    files: {
      'network.txt': 'Servers\n  web-01  public website, must be reachable on 443 from the Internet\n  db-01   customer database, must never be reachable from the Internet\n\nRequirement: if web-01 is compromised, it must not be able to reach db-01.',
    },
    commands: ['zone', 'fw', 'iptables'],
    words: ['list', 'set', 'move', 'test', 'simulate', 'reset', 'allow', 'deny', 'up', 'down', 'web-01', 'db-01', 'Internet', 'dmz', 'lan'],
    run(argv, _raw, emit) {
      const [cmd, sub, ...rest] = argv
      if (cmd === 'iptables') return out(listRules())
      if (cmd === 'zone') {
        if (!sub || sub === 'list') return out(table([['HOST', 'ZONE'], ['web-01', webZone.toUpperCase()], ['db-01', 'LAN']]))
        if (sub === 'set') {
          const [host, zone] = rest
          if (host !== 'web-01') return fail('Only web-01 can be moved in this lab. db-01 stays in the internal LAN.')
          if (zone !== 'dmz' && zone !== 'lan') return fail('usage: zone set web-01 dmz|lan')
          webZone = zone
          if (zone === 'dmz') emit('zone:web:dmz')
          return ok(`web-01 moved to ${zone.toUpperCase()}.`)
        }
        return fail('usage: zone list | zone set web-01 dmz|lan')
      }
      if (cmd !== 'fw') return undefined
      switch (sub) {
        case undefined: case 'list': case 'show': return out(listRules())
        case 'reset': rules = initialRules.map(rule => ({ ...rule })); return ok(`Rules restored.\n\n${listRules()}`)
        case 'set': {
          const index = Number(rest[0]) - 1
          const action = rest[1]?.toUpperCase()
          if (!rules[index] || (action !== 'ALLOW' && action !== 'DENY')) return fail('usage: fw set <rule number> allow|deny')
          rules = rules.map((rule, i) => i === index ? { ...rule, action } : rule)
          return changed(emit, `Rule ${index + 1} set to ${action}.`)
        }
        case 'move': {
          const index = Number(rest[0]) - 1
          const target = rest[1] === 'up' ? index - 1 : rest[1] === 'down' ? index + 1 : Number(rest[1]) - 1
          if (!rules[index] || !rules[target]) return fail('usage: fw move <n> up|down')
          const next = [...rules]
          const [moved] = next.splice(index, 1)
          next.splice(target, 0, moved)
          rules = next
          return changed(emit, `Rule moved to position ${target + 1}.`)
        }
        case 'test': {
          const [src, dst, port] = rest
          if (!endpoints.includes(src as Endpoint) || !endpoints.includes(dst as Endpoint) || !port) return fail('usage: fw test <Internet|web-01|db-01> <web-01|db-01> <port>')
          const result = evaluate(rules, { src: src as Endpoint, dst: dst as Endpoint, port })
          return out(`${src} → ${dst}:${port}  =>  ${result.action}${result.rule ? ` (rule ${result.rule})` : ' (default policy)'}`)
        }
        case 'simulate': {
          emit('fw:simulated')
          const results = flows.map(flow => {
            const { action, rule } = evaluate(rules, flow)
            let pass = action === flow.expect
            let note = `expected ${flow.expect}`
            if (pass && flow.dst === 'web-01' && webZone === 'lan') { pass = false; note = 'reachable, but web-01 still sits in the LAN next to the database' }
            return `${pass ? '✔ PASS' : '✘ FAIL'}  ${flow.label.padEnd(40)} ${action}${rule ? ` · rule ${rule}` : ' · default'}  (${note})`
          })
          const allPass = results.every(line => line.startsWith('✔'))
          if (allPass) emit('fw:sim-pass')
          return [{ text: `Simulating traffic…\n${results.join('\n')}\n\n${allPass ? 'Design secure: the website is up and every path to db-01 is blocked.' : 'Design not secure yet.'}`, tone: allPass ? 'ok' : 'error' }]
        }
        default: return fail('Unknown fw command. Type "help".')
      }
    },
  }
}

/* ------------------------------------------------------------------ */
/* Subnetting: ipcalc                                                  */
/* ------------------------------------------------------------------ */

export function createSubnetPack(): CommandPack {
  const solved = new Set<string>()
  const toBinary = (ip: string) => ip.split('.').map(part => Number(part).toString(2).padStart(8, '0')).join('.')
  return {
    user: 'student', host: 'netlab', cwd: '~',
    banner: 'Subnet workbench. ipcalc does real IPv4 math. Type "help".',
    help: [
      '  ipcalc <ip>/<prefix>          network, broadcast, host range   e.g. ipcalc 192.168.10.77/26',
      '  subnet split <net>/<p> <n>    split a network into n equal subnets   e.g. subnet split 10.0.0.0/24 4',
      '  questions                     show the lab questions',
      '  answer <q1|q2|q3> <value>     submit an answer',
      '',
      'Shell: ls, cat <file>, history, clear',
    ].join('\n'),
    files: { 'cheatsheet.txt': 'Block size = 256 - mask octet\n/24 → 255.255.255.0   (256 addresses)\n/25 → 255.255.255.128 (128)\n/26 → 255.255.255.192 (64)\n/27 → 255.255.255.224 (32)\nUsable hosts = addresses - 2 (network + broadcast)' },
    commands: ['ipcalc', 'subnet', 'questions', 'answer'],
    words: ['split', 'q1', 'q2', 'q3', '192.168.10.77/26', '10.0.0.0/24'],
    run(argv, _raw, emit) {
      const [cmd, ...args] = argv
      if (cmd === 'questions') return out(subnetQuestions.map(item => `${solved.has(item.id) ? '✔' : ' '} ${item.id}  ${item.prompt}`).join('\n'))
      if (cmd === 'answer') {
        const question = subnetQuestions.find(item => item.id === args[0])
        if (!question || !args[1]) return fail('usage: answer <q1|q2|q3> <value>')
        if (args[1].replace(/\s/g, '') !== question.answer) return fail(`${question.id}: not quite. Check the block size with ipcalc.`)
        solved.add(question.id)
        emit(`subnet:${question.id}`)
        return ok(`${question.id}: correct (${question.answer}).`)
      }
      if (cmd === 'ipcalc') {
        const [ip, prefix] = (args[0] ?? '').split('/')
        const result = calcSubnet(ip, Number(prefix))
        if (!result || !/^\d+$/.test(prefix ?? '')) return fail('usage: ipcalc <ip>/<prefix>   e.g. ipcalc 192.168.10.77/26')
        return out([
          `Address:   ${ip.padEnd(18)} ${toBinary(ip)}`,
          `Netmask:   ${`${result.mask} = ${prefix}`.padEnd(18)} ${toBinary(result.mask)}`,
          `Network:   ${`${result.network}/${prefix}`.padEnd(18)} ${toBinary(result.network)}`,
          `Broadcast: ${result.broadcast}`,
          `HostMin:   ${result.first}`,
          `HostMax:   ${result.last}`,
          `Hosts/Net: ${result.usable}`,
        ].join('\n'))
      }
      if (cmd === 'subnet' && args[0] === 'split') {
        const [network, prefixText] = (args[1] ?? '').split('/')
        const count = Number(args[2])
        const prefix = Number(prefixText)
        const base = calcSubnet(network, prefix)
        const extraBits = Math.log2(count)
        if (!base || !Number.isInteger(extraBits) || extraBits < 1 || count > 256 || prefix + extraBits > 30) return fail('usage: subnet split <network>/<prefix> <2|4|8…256>   e.g. subnet split 10.0.0.0/24 4')
        const newPrefix = prefix + extraBits
        const size = 2 ** (32 - newPrefix)
        const rows = Array.from({ length: count }, (_, index) => {
          const start = base.networkInt + index * size
          return [`${intToIp(start)}/${newPrefix}`, `${intToIp(start + 1)} - ${intToIp(start + size - 2)}`, intToIp(start + size - 1)]
        })
        return out(table([['SUBNET', 'USABLE RANGE', 'BROADCAST'], ...rows]))
      }
      return undefined
    },
  }
}
