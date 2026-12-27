import type { Lab } from '@/features/labs/catalog/labs'

/** Rooms that teach attack techniques ask for the pledge first. */
export const isOffensive = (lab: Lab) => lab.category === 'Penetration Testing' || lab.category === 'Web Security' || lab.slug === 'linux-privilege-escalation'
