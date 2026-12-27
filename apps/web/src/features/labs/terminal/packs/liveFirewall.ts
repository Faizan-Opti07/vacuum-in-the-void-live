import { decide, judge, packetAt, readAddress, readPort, startWall, wallEvents, wallIsRight, wallNodes, type Wall, type WallRule } from '@/features/labs/scenarios/liveWall'
import { fail, ok, out, packShell, table, type CommandPack, type Emit, type Shell, type ShellLine } from '@/features/labs/terminal/shell'

const MOST_RULES = 24
const short = (rule: Pick<WallRule, 'from' | 'to' | 'port'>) => `${rule.from}|${rule.to}|${rule.port}`

/** Reads what follows allow or deny: "443", "443/tcp" or "from A to B port N". */
function readMatch(words: string[]): Pick<WallRule, 'from' | 'to' | 'port'> | string {
  const match = { from: 'any', to: 'any', port: 'any' }
  const rest = words.filter(word => !['in', 'out', 'route'].includes(word))
  if (!rest.length) return 'Say what: a port (443), or from <address> to <address> port <number>.'
  if (rest.length === 1) { const port = readPort(rest[0]); return port ? { ...match, port } : `"${rest[0]}" is not a port. Use 1 to 65535.` }
  for (let index = 0; index < rest.length; index += 2) {
    const [key, value = ''] = [rest[index], rest[index + 1]]
    if (key === 'proto') continue
    if (key === 'from' || key === 'to') { const address = readAddress(value); if (!address) return `"${value}" is not an address. Use any, 10.0.9.5 or 10.0.5.0/24.`; match[key] = address }
    else if (key === 'port') { const port = readPort(value); if (!port) return `"${value}" is not a port. Use 1 to 65535.`; match.port = port }
    else return `I do not know "${key}". Use: from, to, port.`
  }
  return match
}

/** The live firewall lab. The rules live here; the picture and the buttons read them and type commands. */
export function createLiveFirewall(): { wall: Wall; shell: Shell } {
  const wall = startWall()

  const list = () => `Status: active\nDefault: ${wall.policy}\n\n${wall.rules.length ? table([['#', 'ACTION', 'FROM', 'TO', 'PORT'], ...wall.rules.map((rule, index) => [index + 1, rule.action.toUpperCase(), rule.from, rule.to, rule.port])]) : '(no rules)'}\n\nThe first rule that matches decides. Otherwise the default does.`
  const changed = (emit: Emit, message: string) => { wallEvents(wall).forEach(emit); return ok(message) }
  const at = (text: string | undefined) => { const index = Number(text) - 1; return wall.rules[index] ? index : -1 }

  function ufw(words: string[], emit: Emit): ShellLine[] {
    let place: number | null = null
    let [cmd, ...args] = words
    if (cmd === 'insert') {
      place = Number(args[0]) - 1
      if (!Number.isInteger(place) || place < 0 || place > wall.rules.length) return fail(`usage: ufw insert <1-${wall.rules.length + 1}> allow|deny …`)
      ;[, cmd, ...args] = args
    }
    if (cmd === 'reject') cmd = 'deny'
    switch (cmd) {
      case 'allow': case 'deny': {
        const match = readMatch(args)
        if (typeof match === 'string') return fail(match)
        const same = wall.rules.findIndex(rule => short(rule) === short(match))
        if (same >= 0 && place === null) {
          if (wall.rules[same].action === cmd) return out('Skipping: this rule exists already.')
          wall.rules[same].action = cmd
          return changed(emit, `Rule ${same + 1} updated. It stays in place ${same + 1}.`)
        }
        if (same >= 0) { wall.rules.splice(same, 1); if (same < place!) place! -= 1 }
        if (wall.rules.length >= MOST_RULES) return fail(`That is a lot of rules. Delete some first (${MOST_RULES} at most).`)
        const position = place ?? wall.rules.length
        wall.rules.splice(position, 0, { id: wall.nextId, action: cmd, ...match })
        wall.nextId += 1
        return changed(emit, `Rule added as number ${position + 1}.`)
      }
      case 'delete': {
        const index = args[0] === 'allow' || args[0] === 'deny'
          ? wall.rules.findIndex(rule => { const match = readMatch(args.slice(1)); return typeof match !== 'string' && rule.action === args[0] && short(rule) === short(match) })
          : at(args[0])
        if (index < 0) return fail('There is no such rule. See the numbers with: ufw status numbered')
        wall.rules.splice(index, 1)
        return changed(emit, `Rule ${index + 1} deleted.`)
      }
      case 'default':
        if (args[0] !== 'allow' && args[0] !== 'deny') return fail('usage: ufw default allow|deny')
        wall.policy = args[0]
        return changed(emit, `Default policy changed to ${args[0]}.`)
      case 'reset': Object.assign(wall, startWall()); return ok('The firewall is back to how you found it.')
      case 'status': case undefined: return out(list())
      case 'enable': return out('The firewall is already active.')
      case 'disable': return fail('Not on a live network. Change the rules instead.')
      default: return fail('Unknown command. Type "help".')
    }
  }

  const pack: CommandPack = {
    user: 'admin', host: 'edge-fw', cwd: '~',
    banner: 'You are on edge-fw. Traffic is running and your rules work at once. Type "help".',
    help,
    files: {
      'network.txt': `${table([['NAME', 'ADDRESS'], ...Object.values(wallNodes).map(node => [node.name, node.address])])}\n\nNeeded: customers reach the shop on 443, the admin reaches it on 22,\nthe shop reaches the database on 5432, the office opens websites on 443.\nNothing else.`,
      'about.txt': 'This is a simulation of one firewall between networks. The commands look like ufw.\nOn a real Linux router, traffic that passes through needs "ufw route …".\nAnswers to allowed traffic come back by themselves, because the firewall remembers connections.',
    },
    commands: ['ufw', 'log', 'test', 'move'],
    words: ['allow', 'deny', 'from', 'to', 'port', 'any', 'insert', 'delete', 'default', 'status', 'numbered', 'reset', 'up', 'down', '10.0.9.5', '10.0.1.10', '10.0.2.20', '192.0.2.50', '10.0.5.0/24'],
    run(argv, _raw, emit) {
      const [cmd, ...args] = argv[0] === 'sudo' ? argv.slice(1) : argv
      switch (cmd) {
        case 'ufw': return ufw(args.map(arg => arg.toLowerCase()), emit)
        case 'move': {
          const index = at(args[0])
          const next = args[1] === 'up' ? index - 1 : args[1] === 'down' ? index + 1 : -1
          if (index < 0 || !wall.rules[next]) return fail('usage: move <rule number> up|down')
          ;[wall.rules[index], wall.rules[next]] = [wall.rules[next], wall.rules[index]]
          return changed(emit, `Rule ${index + 1} is now rule ${next + 1}.`)
        }
        case 'log': return out(table([['VERDICT', 'RULE', 'FROM', 'TO', 'PORT', 'WHAT'], ...Array.from({ length: 16 }, (_, index) => { const packet = packetAt(index); const { verdict, rule } = decide(wall, packet); return [verdict.toUpperCase(), rule ?? 'default', packet.from, packet.to, packet.port, packet.kind.label] })]))
        case 'test': {
          const right = wallIsRight(wall)
          if (right) emit('wall:held')
          const rows = judge(wall).map(item => `${item.right ? '✔' : '✘'} ${item.kind.label.padEnd(30)} should be ${item.kind.want === 'allow' ? 'let through' : 'stopped'}`)
          return [{ text: `${rows.join('\n')}\n\n${right ? 'Everything is right. Customers get in, attackers do not.' : 'Not right yet. Look at the lines with ✘.'}`, tone: right ? 'ok' : 'error' }]
        }
        default: return undefined
      }
    },
  }
  return { wall, shell: packShell(pack) }
}

const help = [
  'See',
  '  log                               the kinds of traffic and what happens to them',
  '  ufw status numbered               your rules',
  '  test                              is everything right?',
  'Change',
  '  ufw allow 443                     allow a port for everybody',
  '  ufw deny from 192.0.2.50          block one sender',
  '  ufw allow from A to B port 22     be precise',
  '  ufw insert 1 deny …               put a rule at the top',
  '  ufw delete <n> · move <n> up|down remove or reorder',
  '  ufw default deny                  what happens when no rule matches',
  '  ufw reset                         start again',
  '',
  'cat network.txt shows who is who.',
].join('\n')
