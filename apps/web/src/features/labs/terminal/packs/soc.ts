import { containment, detectionRule, goodContainment, hypotheses, socEvents, type SocEvent } from '@/features/labs/scenarios/soc'
import { fail, ok, option, out, type CommandPack, type Emit, type ShellLine } from '@/features/labs/terminal/shell'

const line = (event: SocEvent) => `${event.time}  ${event.id.padEnd(4)} ${event.host.padEnd(8)} ${event.severity.padEnd(8)} ${event.source.padEnd(8)} ${event.message}`
const header = `${'TIME'.padEnd(8)}  ${'ID'.padEnd(4)} ${'HOST'.padEnd(8)} ${'SEVERITY'.padEnd(8)} ${'SOURCE'.padEnd(8)} MESSAGE`

const containmentCommands: Record<string, string> = {
  'isolate db-01': 'isolate-db-01',
  'shutdown db-01': 'shutdown-db-01',
  'disable-account backup_svc': 'disable-backup_svc',
  'disable backup_svc': 'disable-backup_svc',
  'block-ip 198.51.100.23': 'block-ip',
  'reimage all': 'reimage-all',
}

export function createSocPack(slug: string): CommandPack {
  const pinned: string[] = []
  const inspected = new Set<string>()
  const actions = new Set<string>()
  const hunting = slug === 'threat-hunting'
  const responding = slug === 'incident-response'

  function emitPins(emit: Emit) {
    const storyCount = pinned.filter(id => socEvents.find(event => event.id === id)?.story).length
    for (let count = 1; count <= storyCount; count += 1) emit(`pin:${count}`)
  }

  function logs(argv: string[], emit: Emit): ShellLine[] {
    const severity = option(argv, '--severity', '-s')?.toUpperCase()
    const host = option(argv, '--host')
    const search = option(argv, '--search', '-q')?.toLowerCase()
    const result = socEvents.filter(event => (!severity || event.severity === severity) && (!host || event.host === host) && (!search || `${event.message} ${event.detail} ${event.host}`.toLowerCase().includes(search)))
    if (severity && result.length) emit(`filter:severity:${severity}`)
    if (host && result.length) emit(`filter:host:${host}`)
    if (search && result.length) emit(`search:${search}`)
    return out(result.length ? `${header}\n${result.map(line).join('\n')}\n\n${result.length} event(s). Inspect one with: show <id>` : 'No events match.')
  }

  const help = [
    'SIEM queries',
    '  logs [--severity CRITICAL] [--host web-01] [--search text]',
    '  grep -i <text> events.log      raw log search (pipes work too)',
    '  show <id>                      full event detail, e.g. show e6',
    'Case work',
    '  verdict <id> tp|fp|benign      classify an event',
    '  pin <id> · unpin <id>          add/remove evidence on the case',
    '  timeline                       pinned events in time order',
    hunting ? 'Hunting\n  hypothesis                     list candidate hypotheses\n  hypothesis choose <n>          pick one\n  detect create <id>             turn an event into a Sigma rule' : '',
    responding ? 'Response\n  contain isolate db-01 | contain disable-account backup_svc\n  contain block-ip 198.51.100.23 | contain shutdown db-01 | contain reimage all' : '',
    '',
    'Shell: ls, cat <file>, history, clear · pipes: cat events.log | grep -i ssh | wc -l',
  ].filter(Boolean).join('\n')

  return {
    user: 'analyst', host: 'siem-01', cwd: '/var/log/siem',
    banner: `SIEM console · ${socEvents.length} events from the last 2 hours in events.log. Type "help".`,
    help,
    files: {
      'events.log': `${header}\n${socEvents.map(line).join('\n')}`,
      'playbook.md': '# Alert triage playbook\n1. Triage: sort by severity, start with CRITICAL\n2. Verify: read the raw detail, decide true or false positive\n3. Scope: pivot on host, user and IP to find related events\n4. Record: pin decisive evidence and build a timeline\n5. Escalate or contain',
    },
    commands: ['logs', 'grep', 'show', 'verdict', 'pin', 'unpin', 'timeline', ...(hunting ? ['hypothesis', 'detect'] : []), ...(responding ? ['contain'] : [])],
    words: ['--severity', '--host', '--search', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'web-01', 'db-01', 'fw-edge', 'ws-14', 'tp', 'fp', 'benign', 'events.log', ...socEvents.map(event => event.id), 'choose', 'create', 'isolate', 'disable-account', 'block-ip', 'backup_svc'],
    run(argv, _raw, emit) {
      const [cmd, ...args] = argv
      switch (cmd) {
        case 'logs': case 'search': return logs(argv, emit)
        case 'grep': {
          const pattern = args.find(arg => !arg.startsWith('-') && arg !== 'events.log')
          if (!pattern || !args.includes('events.log')) return fail('usage: grep -i <text> events.log')
          const insensitive = args.includes('-i')
          const rows = socEvents.map(line).filter(row => insensitive ? row.toLowerCase().includes(pattern.toLowerCase()) : row.includes(pattern))
          const detailHits = socEvents.filter(event => !rows.includes(line(event)) && (insensitive ? event.detail.toLowerCase().includes(pattern.toLowerCase()) : event.detail.includes(pattern))).map(line)
          const all = [...rows, ...detailHits]
          if (all.length) emit(`search:${pattern.toLowerCase()}`)
          return out(all.join('\n') || '')
        }
        case 'show': {
          const event = socEvents.find(item => item.id === args[0])
          if (!event) return fail('usage: show <id>   (ids are in the second column, e.g. e6)')
          inspected.add(event.id)
          emit(`inspect:${event.id}`)
          return out(`${line(event)}\n  detail: ${event.detail}`)
        }
        case 'verdict': {
          const event = socEvents.find(item => item.id === args[0])
          const map: Record<string, SocEvent['verdict']> = { tp: 'true-positive', 'true-positive': 'true-positive', fp: 'false-positive', 'false-positive': 'false-positive', benign: 'benign' }
          const verdict = map[args[1] ?? '']
          if (!event || !verdict) return fail('usage: verdict <id> tp|fp|benign')
          if (verdict !== event.verdict) return fail(`Look again at the detail line (show ${event.id}). ${event.story ? 'This event fits the attack chain.' : 'This matches normal, expected activity.'}`)
          if (event.severity === 'CRITICAL') emit(`verdict:${verdict}`)
          emit(`verdict:${event.id}`)
          return ok(`Correct: ${event.message} is ${verdict.replace('-', ' ')}.`)
        }
        case 'pin': {
          const event = socEvents.find(item => item.id === args[0])
          if (!event) return fail('usage: pin <id>')
          if (!pinned.includes(event.id)) pinned.push(event.id)
          emitPins(emit)
          return event.story ? ok(`Pinned ${event.id}: ${event.message}`) : fail(`Pinned ${event.id}, but it is routine activity that does not explain the intrusion. Consider: unpin ${event.id}`)
        }
        case 'unpin': {
          const index = pinned.indexOf(args[0] ?? '')
          if (index < 0) return fail('That event is not pinned.')
          pinned.splice(index, 1)
          return ok(`Unpinned ${args[0]}.`)
        }
        case 'timeline': {
          if (!pinned.length) return out('No pinned evidence yet. Use: pin <id>')
          const rows = pinned.map(id => socEvents.find(event => event.id === id)!).sort((a, b) => a.time.localeCompare(b.time))
          return out(rows.map(event => `${event.time}  ${event.story ? '●' : '○ (noise)'} ${event.message}`).join('\n'))
        }
        case 'hypothesis': {
          if (!hunting) return undefined
          if (args[0] !== 'choose') return out(hypotheses.map((item, index) => `${index + 1}. ${item.text}`).join('\n') + '\n\nPick one with: hypothesis choose <n>')
          const choice = hypotheses[Number(args[1]) - 1]
          if (!choice) return fail('usage: hypothesis choose <1-3>')
          if (choice.id !== 'good') return fail('Not testable. A good hypothesis names an observable behavior you can confirm or rule out.')
          emit('hypothesis:set')
          return ok('Testable: it names a behavior, a parent process and where to look. Now hunt for it: grep -i powershell events.log')
        }
        case 'detect': {
          if (!hunting) return undefined
          if (args[0] !== 'create' || !args[1]) return fail('usage: detect create <id>')
          if (args[1] !== 'e5') return fail('That event does not describe a repeatable attacker behavior worth a detection rule.')
          if (!inspected.has('e5')) return fail('Inspect the event before writing a rule: show e5')
          emit('detection:created')
          return ok(`Detection created (Sigma):\n${detectionRule}`)
        }
        case 'contain': {
          if (!responding) return undefined
          const id = containmentCommands[args.join(' ')]
          if (!id) return fail('usage: contain isolate db-01 | disable-account backup_svc | block-ip 198.51.100.23 | shutdown db-01 | reimage all')
          const action = containment.find(item => item.id === id)!
          actions.add(id)
          if (!goodContainment.has(id)) return fail(`${action.label}: ${action.feedback}`)
          emit(`contain:${id}`)
          return ok(`${action.label}: ${action.feedback}`)
        }
        default: return undefined
      }
    },
  }
}
