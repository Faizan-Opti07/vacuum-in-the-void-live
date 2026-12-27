import { enumHosts, hostsInRange, inEnumScope } from './network'

/* The recon console, without the page around it. See dmz.ts. */

export interface Recon { discovered: string[]; scanned: string[]; findings: string[]; log: string[] }
export type ReconAction = { do: 'discover'; target: string } | { do: 'scan'; ip: string } | { do: 'banner' | 'finding'; ip: string; port: number }

export const startRecon = (): Recon => ({ discovered: [], scanned: [], findings: [], log: ['Scope: 10.10.24.0/24 only. Anything else is blocked.'] })
const service = (ip: string, port: number) => enumHosts.find(item => item.ip === ip)?.services.find(item => item.port === port)

export function readRecon({ do: what, target, ip, port }: Record<string, unknown>): ReconAction | null {
  if (what === 'discover') return typeof target === 'string' && target.length <= 60 ? { do: what, target } : null
  if (typeof ip !== 'string' || !enumHosts.some(item => item.ip === ip)) return null
  if (what === 'scan') return { do: what, ip }
  if ((what === 'banner' || what === 'finding') && typeof port === 'number' && service(ip, port)) return { do: what, ip, port }
  return null
}

export function changeRecon(state: Recon, action: ReconAction): Recon {
  switch (action.do) {
    case 'discover': {
      if (!inEnumScope(action.target)) return { ...state, log: [`✗ ${action.target} is out of scope. Scan refused.`, ...state.log] }
      const found = hostsInRange(action.target).map(item => item.ip)
      return { ...state, discovered: [...new Set([...state.discovered, ...found])], log: [`$ nmap -sn ${action.target}  → ${found.length} host${found.length === 1 ? '' : 's'} up`, ...state.log] }
    }
    case 'scan': return { ...state, scanned: [...new Set([...state.scanned, action.ip])], log: [`$ nmap -sV ${action.ip}  → ${enumHosts.find(item => item.ip === action.ip)?.services.length} open ports`, ...state.log] }
    case 'finding': return { ...state, findings: [...new Set([...state.findings, service(action.ip, action.port)!.banner])] }
    case 'banner': return state
  }
}

export function reconEvents(action: ReconAction): string[] {
  switch (action.do) {
    case 'discover': return !inEnumScope(action.target) ? ['scope:violation'] : hostsInRange(action.target).length ? ['scan:discovery'] : []
    case 'scan': return [`scan:services:${action.ip}`]
    case 'banner': return ['banner:any', `banner:${action.ip}:${action.port}`]
    case 'finding': return [`finding:${service(action.ip, action.port)?.finding ?? 'info'}`]
  }
}
