import type { Lab, LabCategory } from './catalog/labs'

/** The order of the labs page. Related tracks share a group, so each group fills whole rows of three. */
export const labGroups: Array<{ name: string; tracks: LabCategory[] }> = [
  { name: 'Linux', tracks: ['Linux'] },
  { name: 'Networking', tracks: ['Networking'] },
  { name: 'SOC and malware', tracks: ['SOC', 'Malware Analysis'] },
  { name: 'Penetration testing and web', tracks: ['Penetration Testing', 'Web Security'] },
  { name: 'Digital forensics', tracks: ['Digital Forensics'] },
  { name: 'Cloud and cryptography', tracks: ['Cloud Security', 'Cryptography'] },
]

const levels: Array<Lab['difficulty']> = ['Beginner', 'Easy', 'Medium', 'Hard']
export const easiestFirst = (labs: Lab[]) => [...labs].sort((a, b) => levels.indexOf(a.difficulty) - levels.indexOf(b.difficulty) || a.duration - b.duration)
