import { Award, BadgeCheck, BarChart3, BookOpen, Coins, FlaskConical, FolderSearch, Gauge, Home, ListChecks, Network, NotebookText, Scale, Settings, ShieldHalf, Sparkles, Stamp, Swords, Trophy, type LucideIcon } from 'lucide-react'

export interface Page {
  to: string
  name: string
  /** What the page is for: the description of the browser tab, and the line in the quick search. */
  text: string
  icon: LucideIcon
  /** For the browser tab, when it says more than the name. */
  title?: string
  /** Other words people look for. */
  also?: string
}

/** The pages of the site. The menus, the browser tab and the quick search all read this list. */
export const pages: Page[] = [
  { to: '/', name: 'Home', title: 'Dashboard', icon: Home, text: 'Continue your cybersecurity learning path and NovaTech network mission.', also: 'dashboard start' },
  { to: '/learn', name: 'Learn', title: 'Learning Academy', icon: BookOpen, text: 'Learn networking and cybersecurity through visual lessons and guided labs.', also: 'lessons academy courses career path' },
  { to: '/practice', name: 'Labs', title: 'Practice Labs', icon: FlaskConical, text: 'Hands-on cybersecurity rooms: Linux, pentesting, SOC, forensics, cloud and malware, all in a safe simulation.', also: 'practice rooms machines' },
  { to: '/guides', name: 'Lab guides', icon: NotebookText, text: 'A guide and a PDF for every lab. Try first, then open the answer.', also: 'pdf help solution walkthrough' },
  { to: '/simulator', name: 'Attack Lab', title: 'Attack Simulator', icon: Swords, text: 'Watch a simulated attack travel from one PC to another, then defend against it.', also: 'simulator' },
  { to: '/battle', name: 'Red vs Blue', icon: ShieldHalf, text: 'Attack or defend a company, against the computer or a friend. Both sides move at the same time.', also: 'battle game match play duel team' },
  { to: '/cases', name: 'Cases', icon: FolderSearch, text: 'Investigate simulated incidents: read the logs, answer the questions, rebuild the attack.', also: 'investigation incident detective' },
  { to: '/experts', name: 'Constellation', icon: Sparkles, text: 'Networking with verified security experts: profiles, live calls and questions about the job.', also: 'experts live call session mentor career' },
  { to: '/networks', name: 'My networks', icon: Network, text: 'Build a network, protect it with a firewall and attack it yourself.', also: 'builder devices router' },
  { to: '/mission', name: 'Daily mission', icon: ListChecks, text: 'Four tasks a day that earn tokens and keep your streak.', also: 'today quiz tasks' },
  { to: '/wallet', name: 'Token wallet', icon: Coins, text: 'Your tokens and the course modules you can unlock with them.', also: 'coins money unlock' },
  { to: '/certificates', name: 'Certificates', icon: BadgeCheck, text: 'Your signed certificates and what you still need for one.', also: 'diploma' },
  { to: '/verify', name: 'Check a certificate', icon: Stamp, text: 'Check that a Vacuum in the Void certificate is real. No account needed.', also: 'verify real fake' },
  { to: '/progress', name: 'My progress', title: 'Your Progress', icon: BarChart3, text: 'XP, completed rooms and skill coverage across every track.', also: 'stats xp streak level skills' },
  { to: '/awards', name: 'Awards', icon: Award, text: 'Badges earned by completing hands-on cybersecurity rooms.', also: 'badges medals' },
  { to: '/leaderboard', name: 'Leaderboard', icon: Trophy, text: 'Learners who chose to share their XP.', also: 'ranking country region best top' },
  { to: '/engine', name: 'Engine room', icon: Gauge, text: 'Send real requests and watch them travel through the server behind this website.', also: 'load balancer redis jwt bloom filter rate limiter postgresql database backend server' },
  { to: '/ethics', name: 'Rules and ethics', icon: Scale, text: 'How to practise security legally, and how these labs keep it safe.', also: 'law legal pledge permission photo credits' },
  { to: '/account', name: 'Account settings', title: 'Your account', icon: Settings, text: 'Password, recovery code, leaderboard and data settings.', also: 'password delete export profile sign in register' },
]

const byAddress = new Map(pages.map(page => [page.to, page]))
export const pageAt = (address: string) => byAddress.get(address)
