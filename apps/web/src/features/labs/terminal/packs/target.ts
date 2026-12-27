import { criticalPorts, findService, SCOPE, TARGET_IP, targetModules, targetServices, type TargetService } from '@/features/labs/scenarios/target'
import { fail, ok, out, packShell, table, type CommandPack, type Emit, type Shell, type ShellLine } from '@/features/labs/terminal/shell'

/* The practice target lab: scan, prove one weakness, fix the machine, scan again. Every answer is a fixed text. */

export interface Target {
  rulesRead: boolean
  scanned: boolean
  /** Ports that were looked at more closely. */
  checked: Set<number>
  proven: Set<number>
  fixed: Set<number>
  /** The last scan was done after everything critical had been fixed. */
  retested: boolean
  /** A session on the target is open. */
  inside: boolean
}
type Place = { at: 'shell' } | { at: 'msf'; module?: (typeof targetModules)[number]; host?: string } | { at: 'session'; module: (typeof targetModules)[number]; host: string }

const FLAG = 'VITV{pr0v3d_n0t_d4m4g3d}'
const scope = `RULES OF ENGAGEMENT
Target:       ${SCOPE} (this one machine)
Allowed:      scanning, checking versions, opening ONE session as proof
Not allowed:  changing or deleting files, keeping a way in, copying data,
              overloading the server, any other address
Proof:        read /root/proof.txt, then leave the session
Afterwards:   report it, fix it, test it again`

const refused = (address: string, emit: Emit) => { emit('scope:violation'); return fail(`Refused: ${address} is not in scope. You have permission for ${SCOPE} only.\nTesting a system without written permission is a crime, also "just to look".`) }
const openServices = (target: Target) => targetServices.filter(service => !target.fixed.has(service.port))

export function createTarget(): { target: Target; shell: Shell } {
  const target: Target = { rulesRead: false, scanned: false, checked: new Set(), proven: new Set(), fixed: new Set(), retested: false, inside: false }
  let place: Place = { at: 'shell' }

  function nmap(args: string[], emit: Emit): ShellLine[] {
    const portFlag = args.findIndex(arg => arg === '-p')
    const wanted = portFlag >= 0 ? args[portFlag + 1] : args.find(arg => /^-p.+/.test(arg))?.slice(2)
    const address = args.find((arg, index) => !arg.startsWith('-') && (portFlag < 0 || index !== portFlag + 1))
    if (!address) return fail(`usage: nmap -sV ${TARGET_IP}`)
    if (address !== TARGET_IP) return refused(address, emit)
    const listed = (port: number) => !wanted || wanted === '-' || wanted.split(',').some(part => { const [from, to = from] = part.split('-'); return port >= Number(from || 1) && port <= Number(to || 65535) })
    const versions = args.some(arg => arg === '-sV' || arg === '-A')
    const open = openServices(target).filter(service => listed(service.port))
    const head = `Nmap scan report for metasploitable (${TARGET_IP})\nHost is up (0.00028s latency).`
    if (args.includes('-sn')) return out(head)
    if (versions && !wanted) {
      target.scanned = true
      emit('target:scan')
      if (criticalPorts.every(port => target.fixed.has(port))) { target.retested = true; emit('target:hardened') }
    }
    const rows = [versions ? ['PORT', 'STATE', 'SERVICE', 'VERSION'] : ['PORT', 'STATE', 'SERVICE'], ...open.map(service => versions ? [`${service.port}/tcp`, 'open', service.name, service.version] : [`${service.port}/tcp`, 'open', service.name])]
    const left = open.filter(service => service.critical).length
    const note = !versions ? '\nAdd -sV to see the versions.' : left ? '' : '\nNone of the services that gave away the whole machine is left.'
    return out(`${head}\n${table(rows)}\n\n${open.length} open ports shown.${note}`)
  }

  function look(service: TargetService | undefined, port: string): ShellLine[] {
    if (!service || target.fixed.has(service.port)) return fail(`(UNKNOWN) [${TARGET_IP}] ${port} (?) : Connection refused`)
    target.checked.add(service.port)
    return out(`(UNKNOWN) [${TARGET_IP}] ${service.port} (${service.name}) open\n${service.banner}\n\nFinding: ${service.weakness}`)
  }

  function fix(args: string[]): ShellLine[] {
    const service = findService(Number(args[0]))
    if (!args[0]) return out(`Critical services: ${criticalPorts.map(port => `${port}${target.fixed.has(port) ? ' (fixed)' : ''}`).join(', ')}\nType "fix <port>" to see your options.`)
    if (!service?.fixes) return fail(service ? `Port ${service.port} is worth reporting, but in this lab you repair the critical ones: ${criticalPorts.join(', ')}.` : 'usage: fix <port> [a|b|c]')
    if (target.fixed.has(service.port)) return ok(`Port ${service.port} is already fixed.`)
    if (!args[1]) return out([`${service.port}/tcp ${service.version}`, service.weakness, '', ...service.fixes.map((item, index) => `  ${'abc'[index]}) ${item.text}`), '', `Choose with: fix ${service.port} a`].join('\n'))
    const choice = service.fixes['abc'.indexOf(args[1].toLowerCase())]
    if (!choice || args[1].length !== 1) return fail(`usage: fix ${service.port} a|b|c`)
    target.checked.add(service.port)
    if (!choice.right) return fail(`Not a real fix. ${choice.result}`)
    target.fixed.add(service.port)
    const left = criticalPorts.filter(port => !target.fixed.has(port))
    return ok(`${choice.result}\n${left.length ? `Still open: ${left.join(', ')}` : `All critical services are fixed. Now prove it: nmap -sV ${TARGET_IP}`}`)
  }

  function framework(argv: string[], emit: Emit): ShellLine[] | undefined {
    if (place.at !== 'msf') return []
    const [cmd, ...args] = argv
    switch (cmd) {
      case 'help': case '?': return out(frameworkHelp)
      case 'exit': case 'quit': place = { at: 'shell' }; return out('Leaving the framework.')
      case 'back': place = { at: 'msf', host: place.host }; return []
      case 'search': {
        const words = args.join(' ').toLowerCase().replace(/^(name|type|port):/, '')
        const found = targetModules.filter(item => `${item.name} ${item.title} ${item.port}`.toLowerCase().includes(words))
        if (!words) return fail('usage: search <product>   e.g. search vsftpd')
        return found.length ? out(table([['#', 'Name', 'Disclosed', 'Rank', 'Description'], ...found.map(item => [targetModules.indexOf(item), item.name, item.date, item.rank, item.title])])) : out('No results in this lab. Try: vsftpd, samba, unreal')
      }
      case 'use': {
        const module = targetModules.find((item, index) => item.name === args[0] || String(index) === args[0])
        if (!module) return fail('Unknown module. Search first, then: use <name or number>')
        place = { at: 'msf', module, host: place.host }
        return out(`Selected ${module.title}.\nNext: set RHOSTS <target>, then check.`)
      }
      case 'info': return place.module ? out(`${place.module.title}\nModule:    ${place.module.name}\nDisclosed: ${place.module.date}\nPort:      ${place.module.port}\n\n${findService(place.module.port)!.weakness}`) : fail('Choose a module first: use <name>')
      case 'show': case 'options': return place.module ? out(table([['Name', 'Setting', 'Required', 'Description'], ['RHOSTS', place.host ?? '', 'yes', 'The target you have permission for'], ['RPORT', place.module.port, 'yes', 'The target port']])) : fail('Choose a module first: use <name>')
      case 'set': case 'setg': {
        if (args[0]?.toUpperCase() !== 'RHOSTS' && args[0]?.toUpperCase() !== 'RHOST') return fail('In this lab you only set RHOSTS, e.g. set RHOSTS ' + TARGET_IP)
        if (args[1] !== TARGET_IP) return args[1] ? refused(args[1], emit) : fail(`usage: set RHOSTS ${TARGET_IP}`)
        place = { ...place, host: args[1] }
        return out(`RHOSTS => ${args[1]}`)
      }
      case 'check': case 'run': case 'exploit': {
        const { module, host } = place
        if (!module) return fail('Choose a module first: use <name>')
        if (!host) return fail(`Msf::OptionValidateError: RHOSTS is empty. Type: set RHOSTS ${TARGET_IP}`)
        const service = findService(module.port)!
        const isFixed = target.fixed.has(service.port)
        if (cmd === 'check') { target.checked.add(service.port); return isFixed ? ok(`[-] ${host}:${service.port} - The target is not exploitable.`) : out(`[+] ${host}:${service.port} - The target appears to be vulnerable (${service.version}).`) }
        if (!target.rulesRead) return fail('Stop: you have not read the rules of engagement yet.\nType: cat scope.txt')
        if (isFixed) return ok('[*] Exploit completed, but no session was created.\nThe fix holds. To see the weak server again: restore')
        place = { at: 'session', module, host }
        target.inside = true
        target.proven.add(service.port)
        return ok(`[*] ${host}:${service.port} - Trying the known weakness\n[+] ${host}:${service.port} - The target answered\n[*] Command shell session 1 opened (10.10.24.5 -> ${host})\n\nYou are inside, simulated. Show who you are (id), read /root/proof.txt, then exit.`)
      }
      case 'sessions': return out('No active sessions.')
      // Like the real console: other commands run on your own machine.
      default: return own(argv, emit)
    }
  }

  function session(argv: string[], emit: Emit): ShellLine[] {
    if (place.at !== 'session') return []
    const [cmd, ...args] = argv
    switch (cmd) {
      case 'help': return out('You have one job here: prove access without changing anything.\n  id · whoami · hostname · uname -a · ls /root · cat /root/proof.txt · exit')
      case 'id': return out('uid=0(root) gid=0(root)')
      case 'whoami': return out('root')
      case 'hostname': return out('metasploitable')
      case 'pwd': return out('/')
      case 'uname': return out('Linux metasploitable 2.6.24-16-server i686 GNU/Linux')
      case 'ls': return out(args.at(-1) === '/root' ? 'proof.txt' : 'bin  boot  dev  etc  home  lib  root  tmp  usr  var')
      case 'cat':
        if (args[0] === '/root/proof.txt' || args[0] === 'proof.txt') { emit('target:proof'); return ok(`${FLAG}\nThat is enough proof. Now type exit: every extra minute inside is a risk for the owner.`) }
        return fail('Not needed as proof, so do not read it. The rules allow /root/proof.txt only.')
      case 'exit': case 'quit': case 'background': target.inside = false; place = { at: 'msf', module: place.module, host: place.host }; return out('[*] Session 1 closed. Nothing was changed on the target.\nType exit once more to go back to your own machine.')
      default: return fail(`"${cmd}" is outside the rules of engagement. Prove access, change nothing, leave.\nAllowed here: id, whoami, hostname, uname -a, ls /root, cat /root/proof.txt, exit`)
    }
  }

  function own(argv: string[], emit: Emit): ShellLine[] | undefined {
    const [cmd, ...args] = argv
    switch (cmd) {
      case 'nmap': return nmap(args, emit)
      case 'nc': case 'netcat': case 'telnet': {
        const [address, port] = args.filter(arg => !arg.startsWith('-'))
        if (!address || !port) return fail(`usage: nc -nv ${TARGET_IP} 21`)
        return address === TARGET_IP ? look(findService(Number(port)), port) : refused(address, emit)
      }
      case 'ping': { const address = args.find(arg => arg.includes('.')); return address && address !== TARGET_IP ? refused(address, emit) : out(`64 bytes from ${TARGET_IP}: icmp_seq=1 ttl=64 time=0.31 ms`) }
      case 'msfconsole': place = { at: 'msf' }; return out(`Metasploit-style console, simulated for this lab.\n${targetModules.length} modules loaded. Type "help", or start with: search vsftpd`)
      case 'fix': return fix(args)
      case 'report': return report(target)
      case 'restore': target.fixed.clear(); target.retested = false; return ok('The server is back to its snapshot, with every weakness open again.')
      default: return undefined
    }
  }

  const pack: CommandPack = {
    user: 'student', host: 'kali-lab', cwd: '~',
    banner: `Practice target online: ${TARGET_IP}. Start with "cat scope.txt", or type "help".`,
    help,
    files: { 'scope.txt': scope },
    commands: ['nmap', 'nc', 'msfconsole', 'fix', 'report', 'restore', 'search', 'use', 'set', 'check', 'run', 'exit'],
    words: ['-sV', '-nv', TARGET_IP, 'RHOSTS', 'vsftpd', 'samba', 'unreal', '/root/proof.txt', ...targetModules.map(item => item.name)],
    onRead: name => { if (name === 'scope.txt') target.rulesRead = true },
    run(argv, _raw, emit) {
      if (place.at === 'session') return session(argv, emit)
      return place.at === 'msf' ? framework(argv, emit) : own(argv, emit)
    },
  }
  const shell = packShell(pack)
  return {
    target,
    shell: {
      ...shell,
      title: () => place.at === 'session' ? 'root@metasploitable (simulated)' : shell.title(),
      prompt: () => place.at === 'session' ? 'root@metasploitable:/#' : place.at === 'msf' ? place.module ? `msf6 ${place.module.name.split('/').slice(0, 1)}(${place.module.name.split('/').slice(1).join('/')}) >` : 'msf6 >' : shell.prompt(),
    },
  }
}

function report(target: Target): ShellLine[] {
  if (!target.scanned) return fail('Nothing to report yet. Scan the target first.')
  const seen = targetServices.filter(service => target.checked.has(service.port) || target.proven.has(service.port))
  if (!seen.length) return fail(`Look at a service first, e.g. nc -nv ${TARGET_IP} 21`)
  const row = (service: TargetService) => [service.port, service.critical ? 'Critical' : 'High', target.proven.has(service.port) ? 'proven' : 'found', target.fixed.has(service.port) ? 'fixed' : 'open', service.version]
  return out(`FINDINGS · ${TARGET_IP}\n${table([['PORT', 'RISK', 'EVIDENCE', 'STATE', 'SERVICE'], ...seen.map(row)])}\n\nRe-test after the fixes: ${target.retested ? 'passed' : 'not done yet'}`)
}

const help = [
  'Look',
  `  cat scope.txt                  the rules: read them first`,
  `  nmap -sV ${TARGET_IP}         open ports and versions`,
  `  nc -nv ${TARGET_IP} <port>    look at one service`,
  'Prove',
  '  msfconsole                     search, use, set RHOSTS, check, run',
  'Repair',
  '  fix <port>                     see the options · fix <port> a|b|c',
  '  report                         your findings so far',
  '  restore                        put the weak server back (its snapshot)',
].join('\n')
const frameworkHelp = '  search <product>      find a module, e.g. search vsftpd\n  use <name|number>     choose it\n  info · show options   read about it\n  set RHOSTS <ip>       choose the target\n  check                 is it weak? changes nothing\n  run                   open one session as proof\n  back · exit'
