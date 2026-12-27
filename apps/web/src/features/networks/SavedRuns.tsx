import { useState } from 'react'
import { DataNotice } from '@/features/auth/AccountNotice'
import { api } from '@/shared/api'
import { useServerAction, useServerData, type ServerData } from '@/shared/useServerData'
import { Steps } from './AttackPanel'
import { attacks, outcomeText, type SavedRun, type Step } from './network'

export function SavedRuns({ runs, reload, token }: { runs: ServerData<SavedRun[]>; reload: () => void; token: string }) {
  const [open, setOpen] = useState<string | null>(null)
  if (runs.state !== 'ready') return <div className="network-runs"><DataNotice data={runs} what="saved simulations" reload={reload} /></div>
  return (
    <section className="panel network-runs" aria-labelledby="runs-heading">
      <h2 id="runs-heading">Saved simulations{runs.data.length > 0 && ` (${runs.data.length})`}</h2>
      {runs.data.length ? <ol>{runs.data.map(item => {
        const { text, tone } = outcomeText(item.attack_type, item.final_result)
        const isOpen = open === item.simulation_id
        return (
          <li key={item.simulation_id}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : item.simulation_id)}>
              <b>{attacks[item.attack_type].name}</b><span>{item.attacker_name} to {item.target_name}</span><span className={`net-outcome ${tone}`}>{item.final_result === 'BLOCKED' ? 'It was stopped' : text}</span><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString('en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
            </button>
            {isOpen && <RunDetail run={item} token={token} deleted={() => { setOpen(null); reload() }} />}
          </li>
        )
      })}</ol> : <p>None yet. Every attack you run is saved here. A certificate needs three.</p>}
    </section>
  )
}

function RunDetail({ run: item, token, deleted }: { run: SavedRun; token: string; deleted: () => void }) {
  const path = `/simulations/${item.simulation_id}`
  const [detail, reload] = useServerData<{ steps: Step[] }>(path, token)
  const { busy, error, run } = useServerAction()
  if (detail.state === 'loading') return <p role="status">Loading…</p>
  if (detail.state !== 'ready') return <DataNotice data={detail} what="saved simulations" reload={reload} />
  return (
    <div className="net-run">
      <Steps steps={detail.data.steps} />
      <p>{item.security_score !== null && `Security score at that moment: ${item.security_score}.`}</p>
      <button type="button" className="button danger-soft compact" disabled={busy !== null} onClick={() => void run('delete', async () => { await api(path, { method: 'DELETE', token }); deleted() })}>Delete simulation</button>
      {error && <p className="action-error" role="alert">{error}</p>}
    </div>
  )
}
