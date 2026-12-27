import { Lock, Trophy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { awardIcons } from './awardIcons'
import { awards, type Award } from './awards'
import { changedHere, useProgressStats } from './progressStore'
import './progress.css'

/** Shows each award the moment it is earned: the lock breaks and the badge appears. */
export function AwardToast() {
  const stats = useProgressStats()
  const unlocked = awards.filter(award => award.progress(stats) >= 1).map(award => award.id).join('|')
  const previous = useRef(unlocked)
  const [queue, setQueue] = useState<Award[]>([])

  useEffect(() => {
    const before = previous.current.split('|')
    previous.current = unlocked
    // Awards that arrive from the server were already celebrated on the other device.
    if (!changedHere()) return
    const now = unlocked.split('|')
    const fresh = awards.filter(award => now.includes(award.id) && !before.includes(award.id))
    if (fresh.length) setQueue(current => [...current, ...fresh])
  }, [unlocked])

  const award = queue[0]
  useEffect(() => {
    if (!award) return
    const timer = window.setTimeout(() => setQueue(current => current.slice(1)), 4600)
    return () => window.clearTimeout(timer)
  }, [award])

  if (!award) return null
  const Icon = awardIcons[award.icon] ?? Trophy
  return (
    <Link className={`award-toast award-${award.tone}`} to="/awards" key={award.id} role="status">
      <span className="award-toast-icon"><Icon size={24} /><Lock size={22} className="award-toast-lock" /></span>
      <span><small>Award unlocked</small><b>{award.title}</b></span>
    </Link>
  )
}
