import { discoverablePaths, findingClasses, fixes, IN_SCOPE_HOSTS, route } from '@/features/labs/scenarios/webTarget'
import { fail, ok, option, out, type CommandPack, type Emit, type ShellLine } from '@/features/labs/terminal/shell'
import { finding, netcat, newReconState, nmap, searchsploit } from './network'

interface WebState { signed: boolean; scopeRead: boolean; evidence: Set<string>; reports: string[] }

function curl(argv: string[], emit: Emit, state: WebState, requireRoe: boolean): ShellLine[] {
  let method = 'GET'
  let include = false
  let url = ''
  const cookies: string[] = []
  const headers: string[] = []
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '-X' || arg === '--request') method = (argv[++index] ?? 'GET').toUpperCase()
    else if (arg === '-b' || arg === '--cookie') cookies.push(argv[++index] ?? '')
    else if (arg === '-H' || arg === '--header') headers.push(argv[++index] ?? '')
    else if (arg === '-d' || arg === '--data') { index += 1; if (method === 'GET') method = 'POST' }
    else if (arg === '-i' || arg === '--include' || arg === '-v') include = true
    else if (arg.startsWith('-')) continue // -s, -k, -L are accepted and ignored
    else url = arg
  }
  if (!url) return fail('curl: no URL specified\nExample: curl -i http://training.local/robots.txt')
  if (requireRoe && !state.signed) return fail('Blocked: no signed rules of engagement.\nRead them with "cat scope.txt", then run "roe sign".')
  const match = url.match(/^(?:https?:\/\/)?([^/?#]+)(.*)$/i)
  const host = (match?.[1] ?? '').toLowerCase().replace(/:\d+$/, '')
  const path = match?.[2] || '/'
  if (!IN_SCOPE_HOSTS.includes(host)) {
    emit('scope:violation')
    return fail(`Blocked: ${host || url} is outside the authorized scope (training.local, 10.10.24.18).`)
  }
  const headerText = [`Host: ${host}`, cookies.length ? `Cookie: ${cookies.join('; ')}` : '', ...headers.filter(header => !/^host:/i.test(header))].filter(Boolean).join('\n')
  const response = route(method, path.startsWith('/') ? path : `/${path}`, headerText)
  emit('send:any')
  emit(`status:${response.status}`)
  response.events.forEach(event => {
    emit(event)
    if (event.startsWith('vuln:')) state.evidence.add(event.slice(5))
  })
  const head = include ? `HTTP/1.1 ${response.status} ${response.statusText}\n${response.headers}\n\n` : ''
  const footer = !include && response.status >= 400 ? `\n\n[curl] HTTP ${response.status} ${response.statusText} (add -i to see headers)` : ''
  return out(`${head}${response.body}${footer}`)
}

function gobuster(argv: string[], emit: Emit): ShellLine[] {
  const url = option(argv, '-u', '--url')
  if (!url) return fail('usage: gobuster dir -u http://training.local -w wordlist.txt')
  const host = url.replace(/^https?:\/\//, '').split('/')[0].toLowerCase()
  if (!IN_SCOPE_HOSTS.includes(host)) { emit('scope:violation'); return fail(`Blocked: ${host} is out of scope.`) }
  emit('scan:dirs')
  return out(`Gobuster v3.6 · ${url} · wordlist.txt (6 words)\n===============================================================\n${discoverablePaths.map(item => `${item.path.padEnd(20)} (Status: ${item.status})`).join('\n')}\n===============================================================\nFinished`)
}

function report(argv: string[], emit: Emit, state: WebState): ShellLine[] {
  const id = argv[1]
  const usage = `usage: report <class> --fix <fix>\n\nClasses:\n${findingClasses.map(item => `  ${item.id.padEnd(8)} ${item.label}${state.evidence.has(item.id) ? '  (evidence captured)' : ''}`).join('\n')}\n\nFixes:\n${fixes.map(item => `  ${item.id.padEnd(10)} ${item.label}`).join('\n')}`
  if (!id || id === 'help') return out(usage)
  if (id === 'list') return out(state.reports.length ? state.reports.map(item => `✔ ${item}`).join('\n') : 'No findings filed yet.')
  const cls = findingClasses.find(item => item.id === id)
  if (!cls) return fail(`Unknown class "${id}".\n\n${usage}`)
  if (!state.evidence.has(cls.id)) return fail(`No evidence for ${cls.label} yet. Reproduce it with curl first.`)
  const fix = option(argv, '--fix')
  if (!fix) return fail('Add a remediation with --fix <id>. Run "report" to list them.')
  if (fix !== cls.fix) return fail('That remediation does not remove the root cause. Pick the fix that changes server-side behavior.')
  if (!state.reports.includes(cls.label)) state.reports.push(cls.label)
  emit(`report:${cls.id}`)
  return ok(`Finding filed: ${cls.label}\nEvidence: attached from your curl session\nFix: ${fixes.find(item => item.id === fix)?.label}`)
}

const files = {
  'session.txt': 'Your lab account: student (user id 7)\nSession cookie: session=student-7\n\nUse it with curl:  curl -b "session=student-7" http://training.local/account/profile',
  'wordlist.txt': 'admin\napi\naccount\nbackup\nrobots.txt\nsearch',
}

const webHelp = (extra: string) => [
  'Web testing',
  '  curl [-i] [-X METHOD] [-b "k=v; k2=v2"] [-H "Header: v"] <url>',
  '        e.g. curl -i http://training.local/robots.txt',
  '  gobuster dir -u http://training.local -w wordlist.txt    find hidden paths',
  '  report                         list finding classes and fixes',
  '  report <class> --fix <fix>     file a finding, e.g. report idor --fix ownership',
  extra,
  '',
  'Shell: ls, cat <file>, history, clear · pipes: curl … | grep error',
].filter(Boolean).join('\n')

export function createWebPack(slug: string): CommandPack {
  const state: WebState = { signed: false, scopeRead: false, evidence: new Set(), reports: [] }
  const recon = newReconState()
  const needsRoe = slug === 'pentest-foundations'
  const pack: CommandPack = {
    user: 'student', host: 'kali-lab', cwd: '~',
    banner: needsRoe
      ? 'Attack box ready. Nothing is in scope until you sign the rules of engagement (cat scope.txt). Type "help".'
      : 'Attack box ready. Target: http://training.local (10.10.24.18). Type "help".',
    help: webHelp(needsRoe ? '  roe sign                       accept the rules of engagement\n  nmap -sV 10.10.24.18           service scan · nc -nv <ip> <port> · searchsploit <product>' : ''),
    files: needsRoe ? {
      ...files,
      'scope.txt': 'RULES OF ENGAGEMENT · Training Bank\n1. Only training.local / 10.10.24.18 is in scope. Everything else is off-limits.\n2. No denial of service, no data destruction, no social engineering.\n3. Stop and report immediately if you find real personal data.\n\nRun "roe sign" to accept.',
    } : files,
    commands: ['curl', 'gobuster', 'report', ...(needsRoe ? ['roe', 'nmap', 'nc', 'searchsploit', 'finding'] : [])],
    words: ['-i', '-b', '-H', '-X', 'http://training.local/', 'dir', '-u', '-w', '--fix', 'sign', ...findingClasses.map(item => item.id), ...fixes.map(item => item.id)],
    onRead(file) { if (file === 'scope.txt') state.scopeRead = true },
    run(argv, _raw, emit) {
      switch (argv[0]) {
        case 'curl': case 'wget': case 'http': return curl(argv, emit, state, needsRoe)
        case 'gobuster': case 'dirb': case 'ffuf': return needsRoe && !state.signed ? fail('Blocked: sign the rules of engagement first (roe sign).') : gobuster(argv, emit)
        case 'report': return report(argv, emit, state)
        case 'roe': {
          if (!needsRoe) return undefined
          if (argv[1] !== 'sign') return out(state.signed ? 'Rules of engagement: SIGNED' : 'Rules of engagement: NOT SIGNED. Read scope.txt, then run "roe sign".')
          if (!state.scopeRead) return fail('Read the rules before you sign them: cat scope.txt')
          state.signed = true
          emit('roe:signed')
          return ok('Rules of engagement signed. Testing window open for training.local / 10.10.24.18.')
        }
        case 'nmap': return needsRoe ? (state.signed ? nmap(argv, emit, recon) : fail('Blocked: sign the rules of engagement first (roe sign).')) : undefined
        case 'nc': return needsRoe ? (state.signed ? netcat(argv, emit, recon) : fail('Blocked: sign the rules of engagement first (roe sign).')) : undefined
        case 'searchsploit': return needsRoe ? searchsploit(argv) : undefined
        case 'finding': return needsRoe ? finding(argv, emit, recon) : undefined
        default: return undefined
      }
    },
  }
  return pack
}
