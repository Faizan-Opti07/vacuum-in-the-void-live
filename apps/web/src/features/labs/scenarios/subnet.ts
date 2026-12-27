import { subnetQuestions } from './network'

/* The subnet workbench, without the page around it. See dmz.ts. */

export interface Subnets { cidr: number; checked: Record<string, { answer: string; right: boolean }> }
export type SubnetAction = { do: 'cidr'; cidr: number } | { do: 'check'; id: string; answer: string }

export const startSubnets = (): Subnets => ({ cidr: 26, checked: {} })

export function readSubnets({ do: what, cidr, id, answer }: Record<string, unknown>): SubnetAction | null {
  if (what === 'cidr') return Number.isInteger(cidr) && (cidr as number) >= 8 && (cidr as number) <= 30 ? { do: what, cidr: cidr as number } : null
  if (what === 'check' && typeof answer === 'string' && answer.length <= 40 && subnetQuestions.some(item => item.id === id)) return { do: what, id: id as string, answer }
  return null
}

export function changeSubnets(state: Subnets, action: SubnetAction): Subnets {
  if (action.do === 'cidr') return { ...state, cidr: action.cidr }
  const right = action.answer.replace(/\s/g, '') === subnetQuestions.find(item => item.id === action.id)?.answer
  return { ...state, checked: { ...state.checked, [action.id]: { answer: action.answer, right } } }
}

export const subnetEvents = (action: SubnetAction, state: Subnets) => action.do === 'check' && state.checked[action.id].right ? [`subnet:${action.id}`] : []
