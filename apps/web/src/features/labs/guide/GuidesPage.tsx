import { BookOpen, Check, Download } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { labs } from '@/features/labs/catalog/labs'
import { LabArt } from '@/features/labs/LabArt'
import { easiestFirst, labGroups } from '@/features/labs/labOrder'
import { useProgressStats } from '@/features/progress/progressStore'
import { guidePdf } from './LabGuidePage'
import '@/features/labs/labCard.css'
import './guide.css'

export function GuidesPage() {
  const { completedLabs } = useProgressStats()
  useEffect(() => { document.title = 'Lab guides · Vacuum in the Void' }, [])
  return (
    <main className="page guides-page">
      <header><span className="eyebrow">LAB GUIDES</span><h1>Try first. Then look.</h1><p>One guide for every lab. It explains the idea at once, and shows the answers only after you have tried.</p></header>
      {labGroups.map(group => (
        <section key={group.name} aria-label={group.name}><h2>{group.name}</h2>
          <ul>{easiestFirst(labs.filter(lab => group.tracks.includes(lab.category))).map(lab => (
            <li key={lab.slug} className={`guide-row panel lab-tone-${lab.tone}`}>
              <LabArt slug={lab.slug} />
              <div><h3><Link to={`/practice/${lab.slug}/guide`}>{lab.title}</Link></h3><p>{lab.difficulty}{completedLabs.includes(lab) && <span><Check size={13} />Lab completed</span>}</p>
                <div><Link className="button secondary compact" to={`/practice/${lab.slug}/guide`} tabIndex={-1} aria-hidden="true"><BookOpen size={14} />Read</Link><a className="button secondary compact" href={guidePdf(lab.slug)} download={`${lab.slug}-guide.pdf`} aria-label={`PDF guide of ${lab.title}`}><Download size={14} />PDF</a></div>
              </div>
            </li>
          ))}</ul>
        </section>
      ))}
    </main>
  )
}
