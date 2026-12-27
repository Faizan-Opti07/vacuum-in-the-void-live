import { ShieldHalf, Swords } from 'lucide-react'
import { GOAL, ROUNDS, type Side } from './rules'

const sides = [
  { side: 'red', icon: Swords, title: 'Attack', text: `Steal ${GOAL} GB before round ${ROUNDS} is over.` },
  { side: 'blue', icon: ShieldHalf, title: 'Defend', text: `Keep the data safe for ${ROUNDS} rounds.` },
] as const

export function SideButtons({ chosen, onChoose }: { chosen?: Side; onChoose: (side: Side) => void }) {
  return (
    <div className="battle-sides" role="group" aria-label="Your side">
      {sides.map(({ side, icon: Icon, title, text }) => (
        <button type="button" key={side} className={side} aria-pressed={chosen === undefined ? undefined : chosen === side} onClick={() => onChoose(side)}><Icon size={22} aria-hidden="true" /><b>{title}</b><small>{text}</small></button>
      ))}
    </div>
  )
}
