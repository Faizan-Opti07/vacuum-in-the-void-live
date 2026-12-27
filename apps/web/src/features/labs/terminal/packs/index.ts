import type { Lab } from '@/features/labs/catalog/labs'
import type { CommandPack } from '@/features/labs/terminal/shell'
import { createCloudPack } from './cloud'
import { createForensicsPack } from './forensics'
import { createMalwarePack } from './malware'
import { createDmzPack, createEnumerationPack, createSubnetPack } from './network'
import { createSocPack } from './soc'
import { createWebPack } from './web'

/** Terminal for every lab that is not already terminal-only. Fresh state per call. */
export function createPack(lab: Lab): CommandPack | null {
  switch (lab.workspace) {
    case 'terminal': return null
    case 'web': return createWebPack(lab.slug)
    case 'soc': return createSocPack(lab.slug)
    case 'forensics': return createForensicsPack(lab.slug)
    case 'cloud': return createCloudPack()
    case 'malware': return createMalwarePack()
    case 'netpath':
      if (lab.slug === 'network-enumeration') return createEnumerationPack()
      if (lab.slug === 'subnetting-lab') return createSubnetPack()
      return createDmzPack()
    default: return null
  }
}
