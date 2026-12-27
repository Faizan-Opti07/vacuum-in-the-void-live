import { labs, type LabCategory } from '@/features/labs/catalog/labs'
import xp from '@vacuum/shared/xp.json'
import type { ProgressStats } from './progressStore'

export interface Award {
  id: string
  title: string
  description: string
  icon: string
  tone: 'lime' | 'cyan' | 'violet' | 'orange' | 'red' | 'green'
  /** 0..1 progress towards the award. */
  progress: (stats: ProgressStats) => number
}

const trackAward = (category: LabCategory, title: string, icon: string, tone: Award['tone']): Award => ({
  id: `track-${category}`,
  title,
  description: `Complete every ${category} room.`,
  icon,
  tone,
  progress: stats => {
    const row = stats.categories.find(item => item.category === category)
    return row && row.labs ? row.completed / row.labs : 0
  },
})

export const awards: Award[] = [
  { id: 'first-task', title: 'First Steps', description: 'Finish your first task in any room.', icon: 'footprints', tone: 'green', progress: stats => Math.min(1, stats.tasksDone) },
  { id: 'first-room', title: 'Room Cleared', description: 'Finish an entire room, checkpoint included.', icon: 'flag', tone: 'lime', progress: stats => Math.min(1, stats.completedLabs.length) },
  { id: 'five-rooms', title: 'Getting Serious', description: 'Finish five rooms.', icon: 'flame', tone: 'orange', progress: stats => Math.min(1, stats.completedLabs.length / 5) },
  { id: 'xp-1000', title: '1K Club', description: 'Earn 1,000 XP.', icon: 'zap', tone: 'cyan', progress: stats => Math.min(1, stats.xp / 1000) },
  { id: 'xp-5000', title: 'Elite Operator', description: 'Earn 5,000 XP.', icon: 'crown', tone: 'violet', progress: stats => Math.min(1, stats.xp / 5000) },
  trackAward('Linux', 'Shell Ninja', 'terminal', 'green'),
  trackAward('Penetration Testing', 'Red Teamer', 'crosshair', 'red'),
  trackAward('SOC', 'Blue Team Analyst', 'shield', 'cyan'),
  trackAward('Digital Forensics', 'Investigator', 'fingerprint', 'violet'),
  trackAward('Networking', 'Network Architect', 'network', 'lime'),
  trackAward('Web Security', 'Web Defender', 'code', 'orange'),
  trackAward('Cloud Security', 'Cloud Guardian', 'cloud', 'cyan'),
  trackAward('Malware Analysis', 'Malware Hunter', 'bug', 'red'),
  trackAward('Cryptography', 'Code Keeper', 'key', 'violet'),
  { id: 'all-lessons', title: 'Solid Ground', description: 'Finish all six foundation lessons.', icon: 'book', tone: 'green', progress: stats => stats.lessonsDone.length / Object.keys(xp.lessons).length },
  { id: 'first-case', title: 'Case Closed', description: 'Solve your first investigation case.', icon: 'search', tone: 'orange', progress: stats => Math.min(1, stats.casesDone.length) },
  { id: 'all-cases', title: 'Lead Investigator', description: 'Solve every investigation case.', icon: 'badge', tone: 'cyan', progress: stats => stats.casesDone.length / Object.keys(xp.cases).length },
  { id: 'all-rooms', title: 'Completionist', description: `Finish all ${labs.length} rooms.`, icon: 'trophy', tone: 'lime', progress: stats => stats.completedLabs.length / labs.length },
]
