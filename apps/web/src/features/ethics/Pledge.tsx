import { Scale } from 'lucide-react'
import { useSyncExternalStore, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { currentProgress, savePledge, subscribeProgress } from '@/features/progress/progressStore'
import './ethics.css'

/** Shows its children once the learner has agreed to the rules. Asked one time per person, and saved with the account. */
export function PledgeGate({ children }: { children: ReactNode }) {
  const agreed = useSyncExternalStore(subscribeProgress, () => currentProgress().pledgedAt > 0)
  if (agreed) return children
  return (
    <main className="page"><section className="pledge panel" aria-labelledby="pledge-title">
      <Scale size={30} aria-hidden="true" />
      <h2 id="pledge-title">Before you learn to attack</h2>
      <p>The skills in this room are used by professional testers, with permission. Using them on someone else’s system without permission is a crime in almost every country.</p>
      <ul>
        <li>I will only test systems I own, or have written permission to test.</li>
        <li>I will stop when I find something sensitive, and tell the owner privately.</li>
        <li>I will never use these skills to harm, spy on or embarrass anyone.</li>
      </ul>
      <div><button type="button" className="button primary" onClick={savePledge}>I agree, open the room</button><Link to="/ethics">Read the full rules</Link></div>
    </section></main>
  )
}
