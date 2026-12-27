import type { LabCategory } from '@/features/labs/catalog/labs'

/** Each path is made of lab tracks, so its progress comes from finished rooms. */
export const careerPaths: Array<{ title: string; description: string; tracks: LabCategory[]; /** Lab whose picture stands for the path */ shot: string; color: 'green' | 'red' | 'violet' }> = [
  { title: 'Blue Team Defender', description: 'Monitor, investigate and contain attacks.', tracks: ['SOC', 'Digital Forensics', 'Malware Analysis'], shot: 'soc-fundamentals', color: 'green' },
  { title: 'Red Team Operator', description: 'Find weaknesses, with permission, and prove their impact.', tracks: ['Penetration Testing', 'Web Security', 'Linux'], shot: 'network-enumeration', color: 'red' },
  { title: 'Security Architect', description: 'Design networks, clouds and encryption that hold.', tracks: ['Networking', 'Cloud Security', 'Cryptography'], shot: 'lan-builder', color: 'violet' },
]
