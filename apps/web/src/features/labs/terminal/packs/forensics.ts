import {
  ACQ_HASH, connections, correctFlags, dnsRows, flagExplanations, httpRows, malfindRows, processes, statements, streams, timelineRows,
} from '@/features/labs/scenarios/forensics'
import { fail, fakeHash, ok, option, out, table, type CommandPack, type Emit, type ShellLine } from '@/features/labs/terminal/shell'

const BINARY = '[binary data · use sha256sum, file or xxd]'

function flagCommand(id: string | undefined, flagged: Set<string>, emit: Emit): ShellLine[] {
  if (!id) return fail('usage: flag <ref>   (refs are shown in the last column, e.g. flag tl-4)')
  if (!correctFlags.has(id)) return fail(`${id}: that item looks normal. Compare it with the rest of the evidence.`)
  flagged.add(id)
  emit(`flag:${id}`)
  return ok(`Flagged ${id}. ${flagExplanations[id]}`)
}

const processTree = () => {
  const depth = (pid: number): number => {
    const proc = processes.find(item => item.pid === pid)
    return !proc || proc.ppid === 0 ? 0 : 1 + depth(proc.ppid)
  }
  return table([['PID', 'PPID', 'ImageFileName', 'Args', 'Ref'], ...processes.map(proc => [proc.pid, proc.ppid, `${'* '.repeat(depth(proc.pid) + 1).trim()} ${proc.name}`, proc.note || '-', proc.id])])
}

const plugins: Record<string, () => string> = {
  'windows.info': () => 'Kernel Base   0xf80261a00000\nNTBuildLab    22621.1.amd64fre.ni_release\nSystemTime    2026-11-29 02:05:41 UTC\nMachine       WS-14 (10.0.4.14)',
  'windows.pslist': () => table([['PID', 'PPID', 'ImageFileName', 'Threads', 'CreateTime'], ...processes.map(proc => [proc.pid, proc.ppid, proc.name, proc.pid === 4 ? 160 : 8, proc.pid === 4120 ? '2026-11-29 02:03:55' : '2026-11-29 00:41:02'])]),
  'windows.pstree': processTree,
  'windows.cmdline': () => table([['PID', 'Process', 'Args'], ...processes.map(proc => [proc.pid, proc.name, proc.pid === 4120 ? 'powershell.exe -nop -w hidden -enc JABjAD0ATgBlAHcALQBPAGIAagBlAGMAdAAgAE4AZQB0AC4AVwBlAGIAQwBsAGkAZQBuAHQA' : proc.pid === 3880 ? 'WINWORD.EXE /n C:\\Users\\ali\\Downloads\\invoice_dec.docm' : `C:\\Windows\\System32\\${proc.name}`])]),
  'windows.netscan': () => table([['Proto', 'LocalAddr', 'ForeignAddr', 'State', 'PID', 'Ref'], ...connections.map(conn => ['TCPv4', conn.local, conn.remote, conn.state, conn.pid, conn.id])]),
  'windows.malfind': () => table([['PID', 'Process', 'Start', 'Protection', 'Hexdump', 'Ref'], ...malfindRows.map(row => [row.pid, row.process, row.address, row.protection, row.header, row.id])]),
}

function baseFiles(): Record<string, string> {
  return {
    'acquisition.txt': `Case 001 · acquisition record\nImage:     disk-image.E01 (12.4 GB)\nSHA-256:   ${ACQ_HASH}\nAcquired:  2026-11-29 03:10 UTC by J. Chen\nWrite blocker: Tableau T35u`,
    'disk-image.E01': BINARY,
    'timeline.csv': `time,action,path,ref\n${timelineRows.map(row => `${row.time},${row.action},${row.path},${row.id}`).join('\n')}`,
    'case-notes.txt': `Statements to classify (classify <id> observation|conclusion)\n${statements.map(item => `${item.id}  ${item.text}`).join('\n')}`,
  }
}

export function createForensicsPack(slug: string): CommandPack {
  const flagged = new Set<string>()
  const answers: Record<string, string> = {}
  const memory = slug === 'memory-forensics'
  const network = slug === 'network-forensics'
  const files = baseFiles()
  if (memory) files['memory.raw'] = BINARY
  if (network) files['capture.pcap'] = BINARY

  const help = [
    'Evidence handling',
    '  sha256sum <file>               hash a file, compare with acquisition.txt',
    '  file <file> · xxd <file>       identify a file / hex dump the first bytes',
    '  flag <ref>                     mark a suspicious item (refs are in the Ref column)',
    '  classify <id> observation|conclusion',
    memory ? 'Memory (Volatility 3)\n  vol -f memory.raw windows.pstree | windows.pslist | windows.cmdline\n  vol -f memory.raw windows.netscan | windows.malfind | windows.info' : '',
    network ? 'Packets (tshark)\n  capinfos capture.pcap\n  tshark -r capture.pcap -q -z conv,ip        conversations\n  tshark -r capture.pcap -q -z follow,tcp,ascii,<stream>\n  tshark -r capture.pcap -Y dns | -Y http.request' : '',
    '',
    'Shell: ls, cat <file>, history, clear · pipes: cat timeline.csv | grep Modified',
  ].filter(Boolean).join('\n')

  function tshark(argv: string[], emit: Emit): ShellLine[] {
    if (option(argv, '-r') !== 'capture.pcap') return fail('usage: tshark -r capture.pcap [-Y filter] [-q -z conv,ip | -z follow,tcp,ascii,<n>]')
    const stats = option(argv, '-z')
    const filter = option(argv, '-Y')?.toLowerCase()
    if (stats?.startsWith('conv')) return out(`IPv4 Conversations\n${table([['Stream', 'Proto', 'Peer', 'Bytes'], ...streams.map((stream, index) => [index, stream.proto, stream.peer, stream.bytes])])}`)
    if (stats?.startsWith('follow')) {
      const index = Number(stats.split(',').pop())
      const stream = streams[index]
      if (!stream) return fail(`No stream ${stats.split(',').pop()}. List them with: tshark -r capture.pcap -q -z conv,ip`)
      emit(`follow:${stream.id}`)
      return out(`===================================================================\nFollow: ${stream.proto} · stream ${index} · 10.0.4.14 ↔ ${stream.peer}\n===================================================================\n${stream.body}`)
    }
    if (filter === 'dns') return out(table([['Query', 'Answer', 'Ref'], ...dnsRows.map(row => [row.query, row.answer, row.id])]))
    if (filter?.startsWith('http')) return out(table([['Method', 'Host', 'URI', 'Size', 'Note', 'Ref'], ...httpRows.map(row => [row.method, '198.51.100.77', row.uri, row.size, row.note || '-', row.id])]))
    return out([
      '    1   0.000000  10.0.4.14 → 10.0.0.10     DNS  Standard query A x7f3k9q2.badcdn.example',
      '    2   0.031204  10.0.0.10 → 10.0.4.14     DNS  Standard query response A 198.51.100.77',
      '    3   0.044871  10.0.4.14 → 198.51.100.77  TCP  49733 → 80 [SYN]',
      '    4   0.089002  10.0.4.14 → 198.51.100.77  HTTP GET /s HTTP/1.1',
      '    5  12.551930  10.0.4.14 → 198.51.100.77  HTTP POST /upload.php HTTP/1.1 (application/octet-stream)',
      '    6  14.002117  10.0.4.14 → 192.0.2.110 TLSv1.3 Application Data',
      '… 18,442 more packets. Narrow down with -Y or -z.',
    ].join('\n'))
  }

  return {
    user: 'examiner', host: 'dfir-ws', cwd: '/cases/case-001',
    banner: 'Forensic workstation. Evidence is mounted read-only. Type "help".',
    help,
    files,
    commands: ['sha256sum', 'file', 'xxd', 'flag', 'classify', ...(memory ? ['vol'] : []), ...(network ? ['tshark', 'capinfos'] : [])],
    words: ['observation', 'conclusion', '-f', '-r', '-Y', '-z', '-q', 'windows.pstree', 'windows.pslist', 'windows.cmdline', 'windows.netscan', 'windows.malfind', 'windows.info', 'conv,ip', 'follow,tcp,ascii,1', 'dns', 'http.request', ...statements.map(item => item.id), ...correctFlags],
    run(argv, _raw, emit) {
      const [cmd, ...args] = argv
      switch (cmd) {
        case 'sha256sum': {
          if (!args[0]) return fail('usage: sha256sum <file>')
          if (!(args[0] in files)) return fail(`sha256sum: ${args[0]}: No such file or directory`)
          if (args[0] === 'disk-image.E01') {
            emit('verify:disk')
            return ok(`${ACQ_HASH}  disk-image.E01\n✔ Matches the acquisition hash in acquisition.txt: integrity verified.`)
          }
          return out(`${fakeHash(files[args[0]])}  ${args[0]}`)
        }
        case 'file': {
          const name = args[0]
          if (!name || !(name in files)) return fail('usage: file <file>')
          const kinds: Record<string, string> = { 'disk-image.E01': 'EWF/Expert Witness/EnCase image file format', 'memory.raw': 'Windows crash dump / raw memory image, 8.0 GB', 'capture.pcap': 'pcap capture file, microsecond ts (little-endian) - version 2.4 (Ethernet)' }
          return out(`${name}: ${kinds[name] ?? 'ASCII text'}`)
        }
        case 'xxd': case 'hexdump': {
          if (args.at(-1) !== 'disk-image.E01') return fail('usage: xxd disk-image.E01')
          return out('00000000: 4556 4609 0d0a ff00 0101 0000 0068 6561  EVF..........hea\n00000010: 4e54 4653 2020 2020 0002 0800 0000 0000  NTFS............\n00000020: 6361 7365 2d30 3031 0000 0000 0000 0000  case-001........\n00000030: 6261 636b 7570 5f73 7663 0001 0800 0000  backup_svc......')
        }
        case 'flag': return flagCommand(args[0], flagged, emit)
        case 'classify': {
          const statement = statements.find(item => item.id === args[0])
          const kind = args[1]?.toLowerCase()
          if (!statement || (kind !== 'observation' && kind !== 'conclusion')) return fail('usage: classify <s1-s4> observation|conclusion   (see case-notes.txt)')
          answers[statement.id] = kind
          const done = statements.filter(item => answers[item.id] === item.kind).length
          if (kind !== statement.kind) return fail(`${statement.id}: not quite. ${kind === 'observation' ? 'This is inferred, not directly visible in the evidence.' : 'This is directly visible in the evidence.'}`)
          if (done === statements.length) emit('classify:done')
          return ok(`${statement.id}: ${kind} ✔  (${done}/${statements.length} correct)`)
        }
        case 'vol': case 'vol.py': case 'volatility': case 'volatility3': {
          if (!memory) return undefined
          if (option(argv, '-f') !== 'memory.raw') return fail('usage: vol -f memory.raw <plugin>')
          const plugin = args.find(arg => arg.startsWith('windows.'))
          if (!plugin) return out(`Volatility 3 Framework 2.7.0\nPlugins: ${Object.keys(plugins).join(', ')}`)
          const render = plugins[plugin]
          if (!render) return fail(`Unknown plugin ${plugin}. Available: ${Object.keys(plugins).join(', ')}`)
          emit(`plugin:${plugin.replace('windows.', '')}`)
          return out(`Volatility 3 Framework 2.7.0\nProgress:  100.00\t\tPDB scanning finished\n\n${render()}`)
        }
        case 'tshark': return network ? tshark(argv, emit) : undefined
        case 'capinfos': return network ? out('File name:           capture.pcap\nFile encapsulation:  Ethernet\nNumber of packets:   18 k\nCapture duration:    1,412 seconds\nFirst packet time:   2026-11-29 02:03:41\nLast packet time:    2026-11-29 02:27:13') : undefined
        default: return undefined
      }
    },
  }
}
