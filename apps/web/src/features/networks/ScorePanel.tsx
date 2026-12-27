import { Link } from 'react-router-dom'
import { api } from '@/shared/api'
import { useServerAction } from '@/shared/useServerData'
import type { ScoreReport, Topology } from './network'

export function ScorePanel({ net, token, report, changed, show }: { net: Topology; token: string; report: ScoreReport | null; changed: boolean; show: (report: ScoreReport) => void }) {
  const { busy, error, run } = useServerAction()
  const score = net.network.security_score
  const check = () => void run('check', async () => show(await api<ScoreReport>(`/networks/${net.network.network_id}/security-score`, { method: 'POST', token })))
  return (
    <>
      <h2>Security score</h2>
      {score !== null && <p className="net-score"><strong>{score}</strong> of 100{changed && <span>From before your last change</span>}</p>}
      <p>Points go off for weak services that outsiders can reach, and for a firewall that also keeps customers out. A <Link to="/certificates">certificate</Link> needs 85.</p>
      <button type="button" className="button primary" disabled={busy !== null || !net.devices.length} onClick={check}>{busy ? 'Checking…' : score === null ? 'Check the network' : 'Check again'}</button>
      {error && <p className="action-error" role="alert">{error}</p>}
      <div role="status" className="net-report">{report && <>
        <h3>Points lost</h3>
        {report.deductions.length ? <ul className="net-points">{report.deductions.map((item, i) => <li key={i}><b>−{item.points}</b><span>{item.reason}</span></li>)}</ul> : <p>None.</p>}
        {report.recommendations.length > 0 && <><h3>What to do</h3><ol className="net-advice">{report.recommendations.map(item => <li key={item.id}><b>{item.title}</b><span>{item.detail}</span></li>)}</ol></>}
      </>}</div>
    </>
  )
}
