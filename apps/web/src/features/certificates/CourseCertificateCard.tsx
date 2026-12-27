import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useProgressStats } from '@/features/progress/progressStore'
import { CertificateSky } from './CertificateSky'
import { courseProgress } from './course'
import './courseCertificateCard.css'

/** The last card of the labs page: what finishing everything leads to. Uses the look of a lab card. */
export function CourseCertificateCard() {
  const { done, total, complete } = courseProgress(useProgressStats())
  return (
    <Link className="lab-card panel lab-tone-orange course-certificate-card" to="/certificates">
      <div className="lab-visual always-dark"><CertificateSky still /></div>
      <div className="lab-card-body">
        <div className="lab-card-tags"><span>Finish the course</span></div>
        <h3>Your certificate</h3>
        <p>Every lab, lesson and investigation done? Then a signed certificate with your name on it is yours.</p>
        <div className="lab-card-foot"><span>{done} of {total} done</span><span className="lab-start">{complete ? 'Get it' : 'See it'} <ChevronRight size={15} /></span></div>
      </div>
    </Link>
  )
}
