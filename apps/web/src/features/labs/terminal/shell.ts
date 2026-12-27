/** Building blocks for lab terminals. Each lab gets a CommandPack with its own tools and state. */
export interface ShellLine { prompt?: string; text: string; tone?: 'error' | 'ok' }
export type Emit = (event: string) => void

export interface CommandPack {
  user: string
  host: string
  cwd: string
  banner: string
  help: string
  /** Files readable with ls / cat. */
  files: Record<string, string>
  /** First-word Tab completion. */
  commands: string[]
  /** Extra argument completions (ids, flags, hosts). */
  words?: string[]
  /** Return undefined to fall back to built-ins (help, ls, cat, echo…). */
  run(argv: string[], raw: string, emit: Emit): ShellLine[] | undefined
  onRead?(file: string): void
}

/** What the terminal window needs from a machine. */
export interface Shell {
  /** For screen readers. */
  label: string
  banner: string
  title(): string
  prompt(): string
  run(line: string, emit: Emit, history: string[]): ShellLine[]
  /** Tab: the completed input when there is one choice, or all choices. */
  complete(input: string): { input?: string; options: string[] }
  /** Commands shown as buttons under the window. */
  tools: string[]
}

export const out = (text: string): ShellLine[] => [{ text }]
export const ok = (text: string): ShellLine[] => [{ text, tone: 'ok' }]
export const fail = (text: string): ShellLine[] => [{ text, tone: 'error' }]

/** Shell-like tokenizer: respects single and double quotes. */
export function tokenize(raw: string) {
  const tokens: string[] = []
  let current = ''
  let quote: string | null = null
  let quoted = false
  for (const char of raw) {
    if (quote) { if (char === quote) quote = null; else current += char; continue }
    if (char === '"' || char === "'") { quote = char; quoted = true; continue }
    if (/\s/.test(char)) { if (current || quoted) { tokens.push(current); current = ''; quoted = false } continue }
    current += char
  }
  if (current || quoted) tokens.push(current)
  return tokens
}

/** Value following a flag, e.g. option(argv, '--bucket'). Also accepts --flag=value. */
export function option(argv: string[], ...names: string[]) {
  for (const name of names) {
    const index = argv.indexOf(name)
    if (index >= 0) return argv[index + 1]
    const inline = argv.find(arg => arg.startsWith(`${name}=`))
    if (inline) return inline.slice(name.length + 1)
  }
  return undefined
}

/** Left-aligned text table. */
export function table(rows: Array<Array<string | number>>) {
  const widths = rows[0].map((_, column) => Math.max(...rows.map(row => String(row[column] ?? '').length)))
  return rows.map(row => row.map((cell, column) => String(cell ?? '').padEnd(widths[column])).join('  ').trimEnd()).join('\n')
}

/** Deterministic fake SHA-256 so hashing any file looks consistent. */
export function fakeHash(input: string) {
  let a = 0x811c9dc5
  let out = ''
  for (let round = 0; round < 8; round += 1) {
    for (const char of `${round}:${input}`) a = Math.imul(a ^ char.charCodeAt(0), 0x01000193) >>> 0
    out += a.toString(16).padStart(8, '0')
  }
  return out
}

/** Split "a | b | c" on pipes that are not inside quotes. */
export function splitPipes(raw: string) {
  const parts: string[] = []
  let current = ''
  let quote: string | null = null
  for (const char of raw) {
    if (quote) { if (char === quote) quote = null; current += char; continue }
    if (char === '"' || char === "'") { quote = char; current += char; continue }
    if (char === '|') { parts.push(current.trim()); current = ''; continue }
    current += char
  }
  parts.push(current.trim())
  return parts.filter(Boolean)
}

/** Unix-style filters that can follow a pipe. */
export function applyFilter(text: string, segment: string, emit: (event: string) => void): { text: string; error?: string } {
  const [cmd, ...args] = tokenize(segment)
  const rows = text.split('\n')
  switch (cmd) {
    case 'grep': {
      const flags = args.filter(arg => arg.startsWith('-')).join('')
      const pattern = args.find(arg => !arg.startsWith('-'))
      if (!pattern) return { text: '', error: 'usage: grep [-i] [-v] <pattern>' }
      const insensitive = flags.includes('i')
      const invert = flags.includes('v')
      const needle = insensitive ? pattern.toLowerCase() : pattern
      const kept = rows.filter(row => (insensitive ? row.toLowerCase() : row).includes(needle) !== invert)
      if (kept.length && !invert) emit(`search:${pattern.toLowerCase()}`)
      return { text: kept.join('\n') }
    }
    case 'head':
    case 'tail': {
      const nIndex = args.indexOf('-n')
      const count = Number(nIndex >= 0 ? args[nIndex + 1] : args.find(arg => /^-\d+$/.test(arg))?.slice(1) ?? 10) || 10
      return { text: (cmd === 'head' ? rows.slice(0, count) : rows.slice(-count)).join('\n') }
    }
    case 'wc': return { text: String(args.includes('-l') ? rows.filter(Boolean).length : text.split(/\s+/).filter(Boolean).length) }
    case 'sort': return { text: [...rows].sort().join('\n') }
    case 'uniq': return { text: rows.filter((row, index) => row !== rows[index - 1]).join('\n') }
    case 'less':
    case 'more':
    case 'cat': return { text }
    default: return { text: '', error: `${cmd}: not available after a pipe (use grep, head, tail, wc -l, sort, uniq)` }
  }
}

/** Commands every lab terminal has. */
function builtin(pack: CommandPack, argv: string[], emit: Emit, history: string[]): ShellLine[] | undefined {
  const [cmd, ...args] = argv
  switch (cmd) {
    case 'help': return [{ text: pack.help }]
    case 'whoami': return [{ text: pack.user }]
    case 'hostname': return [{ text: pack.host }]
    case 'pwd': return [{ text: pack.cwd }]
    case 'id': return [{ text: `uid=1000(${pack.user}) gid=1000(${pack.user}) groups=1000(${pack.user})` }]
    case 'date': return [{ text: 'Mon Dec 21 02:30:00 UTC 2026' }]
    case 'echo': return [{ text: args.join(' ') }]
    case 'history': return [{ text: history.map((item, index) => `${String(index + 1).padStart(4)}  ${item}`).join('\n') || '(empty)' }]
    case 'ls': {
      const names = Object.keys(pack.files).sort()
      if (!args.some(arg => arg.startsWith('-l'))) return [{ text: names.join('  ') }]
      return [{ text: names.map(name => `-rw-r--r-- ${pack.user.padEnd(9)} ${String(pack.files[name].length).padStart(6)}  ${name}`).join('\n') }]
    }
    case 'cat':
    case 'less':
    case 'more': {
      if (!args.length) return [{ text: `${cmd}: missing file operand`, tone: 'error' }]
      const output: string[] = []
      for (const name of args) {
        const clean = name.replace(/^\.\//, '')
        if (!Object.hasOwn(pack.files, clean)) return [{ text: `${cmd}: ${name}: No such file or directory`, tone: 'error' }]
        output.push(pack.files[clean])
        emit(`read:${clean}`)
        pack.onRead?.(clean)
      }
      return [{ text: output.join('\n') }]
    }
    default: return undefined
  }
}

/** Runs one typed line in a lab terminal, pipes included. */
export function runLine(pack: CommandPack, raw: string, emit: Emit, history: string[] = []): ShellLine[] {
  const [first, ...filters] = splitPipes(raw)
  if (!first) return []
  const argv = tokenize(first)
  if (!argv.length) return []
  emit(`run:${raw.trim().replace(/\s+/g, ' ').toLowerCase()}`)
  emit(`cmd:${argv[0].toLowerCase()}`)
  let result = pack.run(argv, first, emit) ?? builtin(pack, argv, emit, history)
  if (!result) return [{ text: `${argv[0]}: command not found. Type "help" to see the tools in this lab.`, tone: 'error' }]
  if (!filters.length) return result
  let text = result.filter(line => !line.prompt).map(line => line.text).join('\n')
  for (const segment of filters) {
    const filtered = applyFilter(text, segment, emit)
    if (filtered.error) return [{ text: filtered.error, tone: 'error' }]
    text = filtered.text
  }
  result = [{ text }]
  return result
}

/** The terminal of a lab that has its own tools. */
export function packShell(pack: CommandPack): Shell {
  return {
    label: `${pack.host} terminal`,
    tools: pack.commands,
    banner: pack.banner,
    title: () => `${pack.user}@${pack.host}`,
    prompt: () => `${pack.user}@${pack.host}:${pack.cwd}$`,
    run: (line, emit, history) => runLine(pack, line, emit, history),
    complete(input) {
      const parts = input.split(' ')
      const partial = parts[parts.length - 1]
      const pool = parts.length === 1 ? [...pack.commands, 'help', 'clear', 'ls', 'cat', 'history'] : [...Object.keys(pack.files), ...(pack.words ?? [])]
      const options = Array.from(new Set(pool.filter(word => word.startsWith(partial))))
      if (options.length !== 1) return { options }
      parts[parts.length - 1] = options[0]
      return { input: `${parts.join(' ')} `, options }
    },
  }
}
