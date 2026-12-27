import { findLab, type Lab } from '@/features/labs/catalog/labs'
import { CAESAR_KEY, CAESAR_PLAIN, HASH_SAMPLE, leakedUsers, shift } from '@/features/labs/scenarios/crypto'
import { connect, createDevice, runCommand, startLan, type Device, type DeviceKind, type Lan } from '@/features/labs/scenarios/lan'
import { headers, mail } from '@/features/labs/scenarios/phishing'
import { challenges } from '@/features/labs/scenarios/secureCode'
import { createLinux } from '@/features/labs/terminal/linux'
import { createPack } from '@/features/labs/terminal/packs'
import { createLiveFirewall } from '@/features/labs/terminal/packs/liveFirewall'
import { createTarget } from '@/features/labs/terminal/packs/target'
import { packShell, type Shell } from '@/features/labs/terminal/shell'
import { sha256 } from '@/shared/sha256'
import { guides } from './guides'

/** What a solved task looks like. Everything here comes from the lab itself, so a guide cannot show something wrong. */
export type Picture =
  | { kind: 'screen'; lines: Array<{ prompt: string; command: string; output: string }> }
  | { kind: 'code'; file: string; before: string; after: string }
  | { kind: 'address'; start: string; owner: string; end: string }
  | { kind: 'rows'; rows: Array<{ label: string; value: string; tone?: 'bad' | 'good' }> }
export interface SolvedTask { picture: Picture; events: string[] }

function machine(lab: Lab): Shell | null {
  if (lab.workspace === 'target') return createTarget().shell
  if (lab.workspace === 'firewall') return createLiveFirewall().shell
  if (lab.workspace === 'terminal') return createLinux(lab)
  const pack = createPack(lab)
  return pack && packShell(pack)
}

/** The LAN lab has no single machine: the devices are set up first, then PC1 types the command. */
function playLan(): SolvedTask[] {
  let lan: Lan = startLan()
  const id = (name: string) => lan.devices.find(device => device.name === name)!.id
  const add = (kind: DeviceKind) => { lan = { ...lan, devices: [...lan.devices, createDevice(kind, lan.devices, 0, 0)] } }
  const cable = (a: string, b: string) => { lan = connect(lan, id(a), id(b)).lan }
  const set = (name: string, change: Partial<Device>, ...ips: string[]) => {
    lan = { ...lan, devices: lan.devices.map(device => device.name === name ? { ...device, ...change, ports: device.ports.map((port, i) => ips[i] ? { ip: ips[i], prefix: 24 } : port) } : device) }
  }
  const setups = [
    () => { cable('PC1', 'Switch1'); cable('PC2', 'Switch1'); set('PC1', {}, '192.168.1.10'); set('PC2', {}, '192.168.1.11') },
    () => { add('server'); cable('Server1', 'Switch1'); set('Server1', { web: true, dnsOn: true, record: { name: 'intranet.local', ip: '192.168.1.20' } }, '192.168.1.20'); set('PC1', { dns: '192.168.1.20' }) },
    () => { add('router'); add('pc'); cable('Router1', 'Switch1'); cable('Router1', 'PC3'); set('Router1', {}, '192.168.1.1', '192.168.2.1'); set('PC1', { gateway: '192.168.1.1' }); set('PC3', { gateway: '192.168.2.1' }, '192.168.2.10') },
  ]
  return guides['lan-builder'].tasks.map((task, index) => {
    setups[index]()
    const events: string[] = []
    const lines = (task.run ?? []).map(command => {
      const result = runCommand(lan, id('PC1'), command)
      if (result.event) events.push(result.event)
      return { prompt: 'PC1>', command, output: result.lines.join('\n') }
    })
    return { picture: { kind: 'screen', lines }, events }
  })
}

/** Labs without a terminal. Their pictures use the lab's own mail, code and numbers. */
const drawn: Record<string, () => Picture[]> = {
  'phishing-analysis': () => {
    const owner = 'account-check.example'
    const at = mail.linkTarget.indexOf(owner)
    return [
      { kind: 'address', start: mail.linkTarget.slice(0, at), owner, end: mail.linkTarget.slice(at + owner.length) },
      { kind: 'rows', rows: headers.filter(item => item.id === 'from' || item.bad).map(item => ({ label: item.name, value: item.value, tone: item.bad ? 'bad' as const : undefined })) },
      { kind: 'rows', rows: [{ label: '1', value: 'Report it to the security team', tone: 'good' }, { label: '2', value: 'Block the domain and remove the mail from every mailbox', tone: 'good' }, { label: '3', value: 'Reset the password of anyone who typed it in', tone: 'good' }] },
    ]
  },
  'cryptography-basics': () => {
    const changed = HASH_SAMPLE.replace('100', '900')
    const twins = leakedUsers.filter(user => leakedUsers.some(other => other !== user && other.password === user.password))
    return [
      { kind: 'rows', rows: [HASH_SAMPLE, changed].map((text, index) => ({ label: text, value: sha256(text), tone: index ? 'bad' as const : 'good' as const })) },
      { kind: 'rows', rows: [{ label: 'Secret', value: shift(CAESAR_PLAIN, CAESAR_KEY), tone: 'bad' }, { label: `Key ${CAESAR_KEY}`, value: CAESAR_PLAIN, tone: 'good' }] },
      { kind: 'rows', rows: [
        ...twins.map(user => ({ label: user.name, value: `${sha256(user.password).slice(0, 32)}…`, tone: 'bad' as const })),
        ...twins.map(user => ({ label: `${user.name} + salt`, value: `${sha256(user.salt + user.password).slice(0, 32)}…`, tone: 'good' as const })),
      ] },
    ]
  },
  'secure-coding': () => challenges.map(item => ({ kind: 'code', file: item.file, before: item.lines[item.bad].trim(), after: item.fixes.find(fix => fix.right)!.code })),
}

/** Solves all three tasks of a lab the way its guide says, and returns what happened. */
export function playGuide(slug: string): SolvedTask[] {
  const lab = findLab(slug)!
  if (drawn[slug]) return drawn[slug]().map(picture => ({ picture, events: [] }))
  if (lab.workspace === 'lan') return playLan()
  const shell = machine(lab)!
  return guides[slug].tasks.map(task => {
    const events: string[] = []
    const lines = (task.run ?? []).map(command => {
      const prompt = shell.prompt()
      return { prompt, command, output: shell.run(command, event => events.push(event), []).map(line => line.text).join('\n').trimEnd() }
    })
    return { picture: { kind: 'screen', lines }, events }
  })
}
