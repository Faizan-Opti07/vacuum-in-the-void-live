/* Build a DMZ ------------------------------------------------------ */
export type Endpoint = 'Internet' | 'web-01' | 'db-01' | 'any'
export interface Rule { id: number; src: Endpoint; dst: Endpoint; port: string; action: 'ALLOW' | 'DENY' }
export interface Flow { label: string; src: Endpoint; dst: Endpoint; port: string; expect: 'ALLOW' | 'DENY' }

export const initialRules: Rule[] = [
  { id: 1, src: 'Internet', dst: 'web-01', port: '443', action: 'ALLOW' },
  { id: 2, src: 'web-01', dst: 'db-01', port: 'any', action: 'ALLOW' },
  { id: 3, src: 'Internet', dst: 'any', port: 'any', action: 'ALLOW' },
  { id: 4, src: 'any', dst: 'any', port: 'any', action: 'DENY' },
]

export const flows: Flow[] = [
  { label: 'Customer HTTPS → web-01:443', src: 'Internet', dst: 'web-01', port: '443', expect: 'ALLOW' },
  { label: 'Attacker → db-01:3306', src: 'Internet', dst: 'db-01', port: '3306', expect: 'DENY' },
  { label: 'Compromised web-01 → db-01:22 (pivot)', src: 'web-01', dst: 'db-01', port: '22', expect: 'DENY' },
]

export function evaluate(rules: Rule[], flow: Pick<Flow, 'src' | 'dst' | 'port'>) {
  const hit = rules.find(rule => (rule.src === 'any' || rule.src === flow.src) && (rule.dst === 'any' || rule.dst === flow.dst) && (rule.port === 'any' || rule.port === flow.port))
  return { action: hit?.action ?? 'DENY', rule: hit ? rules.indexOf(hit) + 1 : null }
}

/** Database paths (every flow except legitimate HTTPS) must be denied. */
export function databaseBlocked(rules: Rule[]) {
  return flows.slice(1).every(flow => evaluate(rules, flow).action === 'DENY')
}

/* Network enumeration ---------------------------------------------- */
export interface Service { port: number; name: string; banner: string; version: string; finding?: string }
export const enumHosts: Array<{ ip: string; name: string; services: Service[] }> = [
  { ip: '10.10.24.1', name: 'gateway', services: [{ port: 53, name: 'domain', version: 'dnsmasq 2.90', banner: 'dnsmasq 2.90' }] },
  { ip: '10.10.24.18', name: 'web-01', services: [
    { port: 21, name: 'ftp', version: 'vsftpd 2.3.4', banner: '220 (vsFTPd 2.3.4)', finding: 'vsftpd' },
    { port: 22, name: 'ssh', version: 'OpenSSH 9.6p1 Ubuntu', banner: 'SSH-2.0-OpenSSH_9.6p1 Ubuntu-3ubuntu13' },
    { port: 80, name: 'http', version: 'nginx 1.24.0', banner: 'HTTP/1.1 200 OK · Server: nginx/1.24.0' },
  ] },
  { ip: '10.10.24.40', name: 'printer', services: [
    { port: 80, name: 'http', version: 'HP embedded web server', banner: 'Embedded web server · default credentials page' },
    { port: 9100, name: 'jetdirect', version: 'HP LaserJet M404', banner: 'HP LaserJet M404 · PJL ready' },
  ] },
]

export function inEnumScope(value: string) {
  const [ip, prefix = '32', ...rest] = value.trim().split('/')
  return rest.length === 0 && /^\d+$/.test(prefix) && Number(prefix) >= 24 && calcSubnet(ip, Number(prefix)) !== null && ip.startsWith('10.10.24.')
}

/** Live lab hosts inside an address or CIDR range. */
export function hostsInRange(value: string) {
  const [ip, prefix = '32'] = value.trim().split('/')
  const range = calcSubnet(ip, Number(prefix))
  return range ? enumHosts.filter(host => calcSubnet(host.ip, Number(prefix))?.network === range.network) : []
}

/* Subnetting ------------------------------------------------------- */
export const subnetQuestions = [
  { id: 'q1', prompt: 'Network address of 192.168.10.77/26', answer: '192.168.10.64' },
  { id: 'q2', prompt: 'Broadcast address of 192.168.10.77/26', answer: '192.168.10.127' },
  { id: 'q3', prompt: '10.0.0.0/24 split into 4 subnets: which one holds 10.0.0.130?', answer: '10.0.0.128/26' },
]

export function maskInfo(cidr: number) {
  const bits = '1'.repeat(cidr).padEnd(32, '0')
  const octets = bits.match(/.{8}/g)!.map(chunk => parseInt(chunk, 2))
  const hostsCount = cidr >= 31 ? (cidr === 32 ? 1 : 2) : 2 ** (32 - cidr) - 2
  const interesting = Math.floor(cidr / 8)
  const block = interesting < 4 ? 256 - octets[interesting] : 1
  return { bits: bits.match(/.{8}/g)!.join('.'), mask: octets.join('.'), hostsCount, block, octet: Math.min(interesting + 1, 4) }
}

export function ipToInt(ip: string) {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return null
  const parts = ip.split('.').map(Number)
  if (parts.some(part => part > 255)) return null
  return parts[0] * 16777216 + parts[1] * 65536 + parts[2] * 256 + parts[3]
}

export function intToIp(value: number) {
  return [24, 16, 8, 0].map(shift => (value >>> shift) & 255).join('.')
}

/** Real IPv4 calculation for "ipcalc 192.168.10.77/26". */
export function calcSubnet(ip: string, cidr: number) {
  const address = ipToInt(ip)
  if (address === null || !Number.isInteger(cidr) || cidr < 0 || cidr > 32) return null
  const mask = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0
  const network = (address & mask) >>> 0
  const broadcast = (network | (~mask >>> 0)) >>> 0
  const usable = cidr >= 31 ? 0 : broadcast - network - 1
  return {
    network: intToIp(network), broadcast: intToIp(broadcast), mask: intToIp(mask), usable,
    first: usable ? intToIp(network + 1) : '-', last: usable ? intToIp(broadcast - 1) : '-', networkInt: network,
  }
}
