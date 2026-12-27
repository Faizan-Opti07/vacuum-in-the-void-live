import { databaseBlocked, evaluate, flows, initialRules, type Flow, type Rule } from './network'

/* The three network benches as plain rules, so that both learners of a team room get the same result. */

export type Zone = 'lan' | 'dmz'
export interface DmzResult { flow: Flow; action: string; rule: number | null; pass: boolean; reason?: string }
export interface Dmz { webZone: Zone; rules: Rule[]; results: DmzResult[] | null; runs: number }
export type DmzAction = { do: 'toggle'; rule: number } | { do: 'move'; rule: number; by: 1 | -1 } | { do: 'zone'; zone: Zone } | { do: 'simulate' } | { do: 'reset' }

export const startDmz = (): Dmz => ({ webZone: 'lan', rules: initialRules, results: null, runs: 0 })

export function readDmz(body: Record<string, unknown>): DmzAction | null {
  const { do: what, rule, by, zone } = body
  if (what === 'simulate' || what === 'reset') return { do: what }
  if (what === 'zone' && (zone === 'lan' || zone === 'dmz')) return { do: what, zone }
  if (typeof rule !== 'number') return null
  if (what === 'toggle') return { do: what, rule }
  if (what === 'move' && (by === 1 || by === -1)) return { do: what, rule, by }
  return null
}

export function changeDmz(state: Dmz, action: DmzAction): Dmz {
  switch (action.do) {
    case 'toggle': return { ...state, results: null, rules: state.rules.map(rule => rule.id === action.rule ? { ...rule, action: rule.action === 'ALLOW' ? 'DENY' : 'ALLOW' } : rule) }
    case 'move': {
      const index = state.rules.findIndex(rule => rule.id === action.rule)
      const target = index + action.by
      if (index === -1 || target < 0 || target >= state.rules.length) return state
      const rules = [...state.rules]
      ;[rules[index], rules[target]] = [rules[target], rules[index]]
      return { ...state, rules, results: null }
    }
    case 'zone': return { ...state, webZone: action.zone, results: null }
    case 'reset': return { ...startDmz(), runs: state.runs }
    case 'simulate': return {
      ...state, runs: state.runs + 1,
      results: flows.map(flow => {
        const { action: verdict, rule } = evaluate(state.rules, flow)
        const inLan = flow.dst === 'web-01' && state.webZone === 'lan'
        const pass = verdict === flow.expect
        return { flow, action: verdict, rule, pass: pass && !inLan, reason: pass && inLan ? 'Reachable, but web-01 sits in the LAN next to the database.' : undefined }
      }),
    }
  }
}

/** What the action finished, for the tasks of the room. */
export function dmzEvents(action: DmzAction, state: Dmz): string[] {
  if (action.do === 'toggle' || action.do === 'move') return databaseBlocked(state.rules) ? ['fw:db-blocked'] : []
  if (action.do === 'zone') return action.zone === 'dmz' ? ['zone:web:dmz'] : []
  if (action.do === 'simulate') return ['fw:simulated', ...(state.results?.every(item => item.pass) ? ['fw:sim-pass'] : [])]
  return []
}
