import {
  BadgeCheck, BookOpen, Bug, Cloud, Code2, Crosshair, Crown, Fingerprint, Flag, Flame, Footprints, KeyRound, Network, Search, ShieldCheck, Terminal, Trophy, Zap,
  type LucideIcon,
} from 'lucide-react'

export const awardIcons: Record<string, LucideIcon> = {
  footprints: Footprints, flag: Flag, flame: Flame, zap: Zap, crown: Crown, terminal: Terminal, crosshair: Crosshair,
  shield: ShieldCheck, fingerprint: Fingerprint, network: Network, code: Code2, cloud: Cloud, bug: Bug, trophy: Trophy,
  key: KeyRound, book: BookOpen, search: Search, badge: BadgeCheck,
}
