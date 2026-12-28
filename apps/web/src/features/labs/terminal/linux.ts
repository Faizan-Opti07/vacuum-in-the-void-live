import { applyFilter, splitPipes, tokenize, type Emit, type Shell, type ShellLine } from './shell'

/* The Linux machine of the terminal labs: a small file system, services and the usual commands. */

/* ------------------------------------------------------------------ */
/* Virtual filesystem                                                  */
/* ------------------------------------------------------------------ */

interface FsNode {
  type: 'file' | 'dir'
  owner: string
  mode: string // three octal digits, e.g. "644"
  suid?: boolean
  content?: string
}
type Fs = Record<string, FsNode>

const HOME = '/home/student'
const dir = (owner = 'root', mode = '755'): FsNode => ({ type: 'dir', owner, mode })
const file = (content: string, owner = 'root', mode = '644', suid = false): FsNode => ({ type: 'file', owner, mode, content, suid })

function buildFs(slug: string): Fs {
  const fs: Fs = {
    '/': dir(), '/home': dir(), [HOME]: dir('student'), '/etc': dir(), '/usr': dir(), '/usr/bin': dir(),
    '/var': dir(), '/var/log': dir(), '/var/log/nginx': dir(), '/tmp': dir('root', '777'), '/opt': dir(),
    [`${HOME}/notes.txt`]: file('Lab notes\n- Ask mentor about permissions\n- Wi-Fi password is NOT stored here anymore', 'student', '644'),
    [`${HOME}/projects`]: dir('student'),
    [`${HOME}/projects/readme.md`]: file('# Projects\nRecon output is kept somewhere hidden in this directory.', 'student'),
    [`${HOME}/projects/.recon`]: dir('student', '700'),
    [`${HOME}/projects/.recon/flag.txt`]: file('VITV{y0u_f0und_th3_h1dd3n_d1r}', 'student', '600'),
    [`${HOME}/scripts`]: dir('student'),
    [`${HOME}/scripts/cleanup.sh`]: file('#!/bin/bash\n# Rotate oversized logs and reclaim space on /var\nfind /var/log -name "*.log" -size +500M -exec gzip {} \\;\nsystemctl restart nginx', 'student', '755'),
    [`${HOME}/scripts/backup.sh`]: file('#!/bin/bash\ntar czf /tmp/home-backup.tgz /home/student', 'student', '755'),
    '/etc/passwd': file('root:x:0:0:root:/root:/bin/bash\nstudent:x:1000:1000:Student:/home/student:/bin/bash\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\nbackup:x:34:34:backup:/var/backups:/usr/sbin/nologin'),
    '/etc/shadow': file('root:$6$…', 'root', '600'),
    '/etc/hostname': file('void-lab'),
    '/etc/crontab': file('SHELL=/bin/sh\n# m h dom mon dow user  command\n17 *  * * *   root    cd / && run-parts --report /etc/cron.hourly\n*/5 *  * * *  root    /opt/backup.sh\n\n# NOTE: /opt/backup.sh is world-writable (777). Any user can change what root runs.'),
    '/opt/backup.sh': file('#!/bin/bash\ntar czf /var/backups/etc.tgz /etc', 'root', '777'),
    '/usr/bin/passwd': file('ELF binary', 'root', '755', true),
    '/usr/bin/sudo': file('ELF binary', 'root', '755', true),
    '/usr/bin/ls': file('ELF binary'),
    '/usr/bin/bash': file('ELF binary'),
    '/var/log/syslog': file('Dec 16 08:01:12 void-lab systemd[1]: nginx.service: Failed with result \'exit-code\'.\nDec 16 08:01:12 void-lab nginx[812]: write() to "/var/log/nginx/access.log" failed (28: No space left on device)'),
    '/var/log/nginx/access.log': file('[4.8 GB of request logs]'),
  }
  if (slug === 'linux-privilege-escalation') {
    fs['/usr/bin/find'] = file('ELF binary', 'root', '755', true)
  }
  return fs
}

function resolvePath(cwd: string, input = '') {
  const raw = input === '' || input === '~' ? HOME : input.startsWith('~/') ? `${HOME}/${input.slice(2)}` : input
  const parts = (raw.startsWith('/') ? raw : `${cwd}/${raw}`).split('/')
  const stack: string[] = []
  for (const part of parts) {
    if (!part || part === '.') continue
    if (part === '..') stack.pop()
    else stack.push(part)
  }
  return `/${stack.join('/')}`
}

function children(fs: Fs, path: string) {
  const prefix = path === '/' ? '/' : `${path}/`
  return Object.keys(fs).filter(key => key !== path && key.startsWith(prefix) && !key.slice(prefix.length).includes('/')).map(key => key.slice(prefix.length)).sort()
}

function modeString(node: FsNode) {
  const bits = node.mode.split('').map(Number)
  const triplet = (n: number, index: number) => {
    const exec = n & 1 ? 'x' : '-'
    return `${n & 4 ? 'r' : '-'}${n & 2 ? 'w' : '-'}${index === 0 && node.suid ? (n & 1 ? 's' : 'S') : exec}`
  }
  return `${node.type === 'dir' ? 'd' : '-'}${bits.map(triplet).join('')}`
}

function canRead(node: FsNode) {
  if (node.owner === 'student') return (Number(node.mode[0]) & 4) !== 0
  return (Number(node.mode[2]) & 4) !== 0
}

/* ------------------------------------------------------------------ */
/* Lab specific command output                                         */
/* ------------------------------------------------------------------ */

const sudoPolicy: Record<string, string> = {
  'linux-privilege-escalation': 'Matching Defaults entries for student on void-lab:\n    env_reset, secure_path=/usr/local/sbin\\:/usr/local/bin\\:/usr/sbin\\:/usr/bin\n\nUser student may run the following commands on void-lab:\n    (root) NOPASSWD: /usr/bin/vim /var/www/html/*\n\n[!] vim can spawn a shell (:!sh). Report this as a misconfiguration.',
  default: 'User student may run the following commands on void-lab:\n    (ALL : ALL) /usr/bin/systemctl, /usr/bin/journalctl',
}

const adCommands: Record<string, string> = {
  'net user /domain': 'User accounts for \\\\DC01.corp.local\n-------------------------------------------------------\nAdministrator   backup_svc   j.chen   krbtgt\nm.ali           s.rivera     student  svc_sql\nThe command completed successfully.',
  klist: 'Current LogonId is 0:0x3e7a1\n\nCached Tickets: (2)\n#0> Client: student @ CORP.LOCAL\n    Server: krbtgt/CORP.LOCAL @ CORP.LOCAL\n    KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96\n    Ticket Flags: forwardable renewable initial pre_authent\n#1> Client: student @ CORP.LOCAL\n    Server: cifs/FS01.corp.local @ CORP.LOCAL\n    KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96',
  'net accounts /domain': 'Force user logoff how long after time expires?: Never\nMinimum password age (days):                 1\nMaximum password age (days):                 90\nMinimum password length:                     14\nLockout threshold:                           5\nLockout duration (minutes):                  30\nLockout observation window (minutes):        30\nThe command completed successfully.',
  'net group "domain admins" /domain': 'Group name     Domain Admins\nMembers\n-------------------------------------------------------\nAdministrator   j.chen\nThe command completed successfully.',
  whoami: 'corp\\student',
}

const processList = 'USER       PID %CPU %MEM COMMAND\nroot         1  0.0  0.4 /sbin/init\nroot       412  0.0  0.2 /usr/sbin/cron -f\nroot       530  0.1  0.6 /usr/sbin/sshd -D\nstudent   1001  0.0  0.3 -bash\nwww-data  1187  0.0  0.5 php-fpm: pool www\nstudent   1204  0.0  0.1 ps aux'

const helpText = (slug: string) => [
  'Navigation   pwd  ls [-la] [path]  cd <dir>  cat <file>  find <dir> -name <n> | -perm -4000',
  'Files        chmod <mode> <file>  grep [-i] <text> <file>  echo <text>  · pipes: ps aux | grep root',
  'System       whoami  id  uname -a  ps aux  df -h  free -h  ss -tulpn  sudo -l',
  'Services     systemctl status|start|stop|enable <service>',
  'Scripts      bash <script.sh>  ./script.sh',
  slug === 'active-directory-basics' ? 'Domain       net user /domain  net group "domain admins" /domain  net accounts /domain  klist' : '',
  'Shell        history  clear  ↑/↓ recall  Tab completes paths',
].filter(Boolean).join('\n')

interface ServiceState { active: boolean; enabled: boolean }

/** A fresh machine. It gives the same answers to the same commands, so two learners can share one. */
export function createLinux(lab: { slug: string; title: string }): Shell {
  const fs = buildFs(lab.slug)
  const services: Record<string, ServiceState> = { nginx: { active: false, enabled: false }, ssh: { active: true, enabled: true }, cron: { active: true, enabled: true } }
  let cwd = HOME
  let diskCleaned = false
  const host = lab.slug === 'active-directory-basics' ? 'ws01' : 'void-lab'
  const prompt = () => `student@${host}:${cwd === HOME ? '~' : cwd.startsWith(`${HOME}/`) ? `~${cwd.slice(HOME.length)}` : cwd}$`

  /** Run a command line, passing its output through any "| grep x | head" filters. */
  function execute(raw: string, emit: Emit, history: string[]): ShellLine[] {
    const [first, ...filters] = splitPipes(raw.replace(/\s*2>\s*(\/dev\/null|&1)/g, ''))
    if (!first) return []
    const result = runCommand(first, emit, history)
    if (!filters.length || result.some(line => line.tone === 'error')) return result
    let text = result.map(line => line.text).join('\n')
    for (const segment of filters) {
      const filtered = applyFilter(text, segment, emit)
      if (filtered.error) return [{ text: filtered.error, tone: 'error' }]
      text = filtered.text
    }
    return [{ text }]
  }

  function runCommand(raw: string, emit: Emit, history: string[]): ShellLine[] {
    const line = raw.trim()
    const normalized = line.toLowerCase().replace(/\s+/g, ' ')
    const [cmd = '', ...args] = tokenize(line)
    const err = (text: string): ShellLine[] => [{ text, tone: 'error' }]
    emit(`run:${normalized}`)
    emit(`cmd:${cmd.toLowerCase()}`)

    if (lab.slug === 'active-directory-basics' && Object.hasOwn(adCommands, normalized)) return [{ text: adCommands[normalized] }]

    switch (cmd) {
      case 'help': return [{ text: helpText(lab.slug) }]
      case 'pwd': return [{ text: cwd }]
      case 'whoami': return [{ text: 'student' }]
      case 'id': return [{ text: 'uid=1000(student) gid=1000(student) groups=1000(student),27(sudo)' }]
      case 'hostname': return [{ text: host }]
      case 'uname': return [{ text: args.includes('-a') ? `Linux ${host} 6.8.0-lab #1 SMP x86_64 GNU/Linux` : 'Linux' }]
      case 'echo': return [{ text: args.join(' ').replace(/^["']|["']$/g, '') }]
      case 'history': return [{ text: history.map((item, index) => `${String(index + 1).padStart(4)}  ${item}`).join('\n') || '(empty)' }]
      case 'ps': return [{ text: processList }]
      case 'free': return [{ text: '               total   used   free\nMem:           3.8Gi  1.1Gi  2.4Gi\nSwap:          1.0Gi     0B  1.0Gi' }]
      case 'ip': return [{ text: '1: lo: <LOOPBACK,UP> inet 127.0.0.1/8\n2: eth0: <BROADCAST,UP> inet 10.10.24.18/24' }]
      case 'ss':
      case 'netstat': return [{ text: `Netid State  Local Address:Port  Process\ntcp   LISTEN 0.0.0.0:22          sshd\n${services.nginx.active ? 'tcp   LISTEN 0.0.0.0:80          nginx\n' : ''}tcp   LISTEN 127.0.0.1:3306      mysqld` }]
      case 'df': return [{ text: `Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda1        20G  7.9G   11G  42% /\n/dev/sda2       5.0G  ${diskCleaned ? '1.1G  3.9G  22%' : '4.9G  100M  98%'} /var\ntmpfs           1.9G     0  1.9G   0% /dev/shm${diskCleaned ? '' : '\n\n[!] /var is 98% full. nginx cannot write logs.'}` }]
      case 'ls': {
        const flags = args.filter(arg => arg.startsWith('-')).join('')
        const target = resolvePath(cwd, args.find(arg => !arg.startsWith('-')) ?? '.') // plain ls lists the current directory
        const node = fs[target]
        if (!node) return err(`ls: cannot access '${args.find(arg => !arg.startsWith('-')) ?? target}': No such file or directory`)
        if (node.type === 'file') return [{ text: target.split('/').pop() ?? target }]
        if (node.owner !== 'student' && target.startsWith('/root')) return err('ls: Permission denied')
        const entries = children(fs, target).filter(name => flags.includes('a') || !name.startsWith('.'))
        if (!flags.includes('l')) return [{ text: entries.join('  ') || '' }]
        const rows = entries.map(name => {
          const child = fs[`${target === '/' ? '' : target}/${name}`]
          return `${modeString(child)} ${child.owner.padEnd(8)} ${child.owner.padEnd(8)} ${name}`
        })
        return [{ text: [`total ${entries.length}`, ...rows].join('\n') }]
      }
      case 'cd': {
        const target = resolvePath(cwd, args[0])
        const node = fs[target]
        if (!node) return err(`cd: ${args[0]}: No such file or directory`)
        if (node.type !== 'dir') return err(`cd: ${args[0]}: Not a directory`)
        cwd = target
        emit(`cwd:${target}`)
        return []
      }
      case 'cat': {
        if (!args[0]) return err('cat: missing file operand')
        const output: string[] = []
        for (const arg of args) {
          const target = resolvePath(cwd, arg)
          const node = fs[target]
          if (!node) return err(`cat: ${arg}: No such file or directory`)
          if (node.type === 'dir') return err(`cat: ${arg}: Is a directory`)
          if (!canRead(node)) return err(`cat: ${arg}: Permission denied`)
          output.push(node.content ?? '')
          emit(`read:${target}`)
        }
        return [{ text: output.join('\n') }]
      }
      case 'grep': {
        const flags = args.filter(arg => arg.startsWith('-')).join('')
        const [pattern, fileArg] = args.filter(arg => !arg.startsWith('-'))
        if (!pattern || !fileArg) return err('usage: grep [-i] [-v] <text> <file>')
        const node = fs[resolvePath(cwd, fileArg)]
        if (!node || node.type !== 'file') return err(`grep: ${fileArg}: No such file`)
        if (!canRead(node)) return err(`grep: ${fileArg}: Permission denied`)
        const fold = (value: string) => flags.includes('i') ? value.toLowerCase() : value
        const needle = fold(pattern)
        return [{ text: (node.content ?? '').split('\n').filter(row => fold(row).includes(needle) !== flags.includes('v')).join('\n') }]
      }
      case 'find': {
        const start = resolvePath(cwd, args[0] && !args[0].startsWith('-') ? args[0] : '.')
        const nameIndex = args.indexOf('-name')
        const permIndex = args.indexOf('-perm')
        const prefix = start === '/' ? '/' : `${start}/`
        let matches = Object.keys(fs).filter(path => path === start || path.startsWith(prefix))
        if (nameIndex >= 0) {
          const name = (args[nameIndex + 1] ?? '').replace(/^["']|["']$/g, '')
          const regex = new RegExp(`^${name.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*')}$`)
          matches = matches.filter(path => regex.test(path.split('/').pop() ?? ''))
          emit(`find:name:${name}`)
        }
        if (permIndex >= 0) {
          const perm = args[permIndex + 1] ?? ''
          if (perm === '-4000' || perm === '-u=s' || perm === '/4000') {
            matches = matches.filter(path => fs[path].suid)
            emit('find:suid')
            const note = lab.slug === 'linux-privilege-escalation' ? '\n\n[!] /usr/bin/find is SUID root. GTFOBins: find . -exec /bin/sh -p \\; -quit' : ''
            return [{ text: matches.join('\n') + note }]
          }
        }
        return [{ text: matches.join('\n') }]
      }
      case 'chmod': {
        const [mode, fileArg] = args
        if (!mode || !fileArg || !/^[0-7]{3}$/.test(mode)) return err('usage: chmod <octal mode, e.g. 600> <file>')
        const target = resolvePath(cwd, fileArg)
        const node = fs[target]
        if (!node) return err(`chmod: cannot access '${fileArg}': No such file or directory`)
        if (node.owner !== 'student') return err(`chmod: changing permissions of '${fileArg}': Operation not permitted`)
        fs[target] = { ...node, mode }
        emit(`chmod:${target}:${mode}`)
        return [{ text: `mode of '${fileArg}' changed to ${modeString({ ...node, mode }).slice(1)}`, tone: 'ok' }]
      }
      case 'sudo': {
        if (args[0] === '-l') return [{ text: sudoPolicy[lab.slug] ?? sudoPolicy.default }]
        if (args[0] === 'systemctl') return execute(args.join(' '), emit, history)
        return err(`Sorry, user student is not allowed to execute '${args.join(' ')}' as root on ${host}.`)
      }
      case 'systemctl': {
        const now = args.includes('--now')
        const [action, rawService] = args.filter(arg => !arg.startsWith('-'))
        const service = rawService?.replace(/\.service$/, '')
        if (!action || !service) return err('usage: systemctl status|start|stop|enable|disable <service>')
        const state = Object.hasOwn(services, service) ? services[service] : undefined
        if (!state) return err(`Unit ${service}.service could not be found.`)
        emit(`systemctl:${action}:${service}`)
        // "Back" means running now and after a reboot, whichever order the learner does it in.
        const active = state.active || action === 'start' || action === 'restart' || (action === 'enable' && now)
        const enabled = state.enabled || action === 'enable'
        if (['start', 'restart', 'enable'].includes(action) && active && enabled) emit(`service:up:${service}`)
        if (action === 'status') return [{ text: `● ${service}.service\n     Loaded: loaded (/lib/systemd/system/${service}.service; ${state.enabled ? 'enabled' : 'disabled'})\n     Active: ${state.active ? 'active (running)' : 'failed (Result: exit-code)'}${!state.active && service === 'nginx' ? '\n  nginx: write() to access.log failed (28: No space left on device)' : ''}`, tone: state.active ? 'ok' : 'error' }]
        if (action === 'start' || action === 'restart') {
          if (service === 'nginx' && !diskCleaned) {
            services.nginx.active = true
            return [{ text: 'Started nginx.service. (Warning: /var is almost full, it may crash again.)', tone: 'ok' }]
          }
          state.active = true
          return [{ text: `Started ${service}.service.`, tone: 'ok' }]
        }
        if (action === 'stop') { state.active = false; return [] }
        if (action === 'enable') { Object.assign(state, { active, enabled: true }); return [{ text: `Created symlink /etc/systemd/system/multi-user.target.wants/${service}.service.`, tone: 'ok' }] }
        if (action === 'disable') { state.enabled = false; return [{ text: `Removed /etc/systemd/system/multi-user.target.wants/${service}.service.` }] }
        if (action === 'is-enabled') return [{ text: state.enabled ? 'enabled' : 'disabled' }]
        return err(`Unknown command verb ${action}.`)
      }
      case 'bash':
      case 'sh': {
        if (!args[0]) return err('Interactive sub-shells are disabled in this sandbox.')
        return runScript(args[0], emit)
      }
      default:
        if (cmd.startsWith('./') || cmd.endsWith('.sh')) return runScript(cmd, emit)
        return err(`bash: ${cmd}: command not found. Type "help".`)
    }
  }

  function runScript(pathArg: string, emit: Emit): ShellLine[] {
    const target = resolvePath(cwd, pathArg)
    const node = fs[target]
    if (!node || node.type !== 'file') return [{ text: `bash: ${pathArg}: No such file or directory`, tone: 'error' }]
    const name = (target.split('/').pop() ?? '').replace(/\.sh$/, '')
    emit(`script:${name}`)
    if (name === 'cleanup') {
      diskCleaned = true
      if (services.nginx.enabled) emit('service:up:nginx')
      services.nginx.active = true
      return [{ text: 'gzip /var/log/nginx/access.log → access.log.gz (4.8G → 210M)\nReclaimed 3.8G on /var\nRestarted nginx.service', tone: 'ok' }]
    }
    if (name === 'backup') return [{ text: 'tar: Removing leading `/\' from member names\nBackup written to /tmp/home-backup.tgz', tone: 'ok' }]
    return [{ text: `${pathArg}: executed (no output)` }]
  }

  return {
    tools: ['ls', 'cd', 'cat', 'find', 'grep', 'chmod', 'ps', 'systemctl', 'sudo'],
    label: 'Simulated Linux terminal',
    banner: `${lab.title} sandbox ready. Type "help" to list available commands.`,
    title: () => prompt().slice(0, -1),
    prompt,
    run: execute,
    complete(input) {
      const parts = input.split(' ')
      const partial = parts[parts.length - 1]
      const slash = partial.lastIndexOf('/')
      const base = slash >= 0 ? partial.slice(0, slash + 1) : ''
      const stem = slash >= 0 ? partial.slice(slash + 1) : partial
      const parent = resolvePath(cwd, base || '.')
      const options = children(fs, parent).filter(name => name.startsWith(stem))
      if (options.length !== 1) return { options }
      const full = `${parent === '/' ? '' : parent}/${options[0]}`
      parts[parts.length - 1] = `${base}${options[0]}${fs[full]?.type === 'dir' ? '/' : ''}`
      return { input: parts.join(' '), options }
    },
  }
}
