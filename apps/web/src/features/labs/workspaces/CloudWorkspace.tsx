import { Check, Cloud, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { WorkspaceProps } from './types'

const allActions = ['s3:*', 's3:GetObject', 's3:PutObject', 's3:DeleteBucket']
const resources = ['*', 'arn:aws:s3:::acme-reports', 'arn:aws:s3:::acme-reports/reports/*']
interface SgRule { id: number; port: string; source: string; note: string }

export function CloudWorkspace({ emit }: WorkspaceProps) {
  const [tab, setTab] = useState<'iam' | 'bucket' | 'sg'>('iam')
  const [actions, setActions] = useState(['s3:*', 's3:GetObject', 's3:DeleteBucket'])
  const [resource, setResource] = useState('*')
  const [blockPublic, setBlockPublic] = useState(false)
  const [acl, setAcl] = useState('public-read')
  const [sg, setSg] = useState<SgRule[]>([
    { id: 1, port: '443', source: '0.0.0.0/0', note: 'public website' },
    { id: 2, port: '22', source: '0.0.0.0/0', note: 'admin SSH' },
    { id: 3, port: '5432', source: '10.0.0.0/16', note: 'app → database' },
  ])
  const [audit, setAudit] = useState<Array<{ ok: boolean; text: string }> | null>(null)

  const iamFixed = actions.length === 1 && actions[0] === 's3:GetObject' && resource === resources[2]
  const bucketFixed = blockPublic && acl === 'private'
  const sshExposed = sg.some(rule => rule.port === '22' && rule.source === '0.0.0.0/0')
  const webOpen = sg.some(rule => rule.port === '443' && rule.source === '0.0.0.0/0')
  const sgFixed = !sshExposed && webOpen

  // Emit once per fix transition so tasks complete as soon as the control is correct.
  const emitted = useRef(new Set<string>())
  useEffect(() => {
    const fire = (event: string, ok: boolean) => { if (ok && !emitted.current.has(event)) { emitted.current.add(event); emit(event) } if (!ok) emitted.current.delete(event) }
    fire('fix:iam', iamFixed)
    fire('fix:bucket', bucketFixed)
    fire('fix:sg', sgFixed)
  }, [iamFixed, bucketFixed, sgFixed, emit])

  function runAudit() {
    setAudit([
      { ok: iamFixed, text: iamFixed ? 'reporting-role is read-only on reports/*' : 'reporting-role: wildcard actions or resources grant far more than reading reports' },
      { ok: bucketFixed, text: bucketFixed ? 'acme-reports is private' : 'acme-reports is readable by anyone on the Internet' },
      { ok: sgFixed, text: sgFixed ? 'SSH limited, HTTPS still public' : !webOpen ? 'HTTPS is closed: the public website is now down' : 'sg-web allows SSH from 0.0.0.0/0' },
    ])
    emit('audit:run')
    if (iamFixed && bucketFixed && sgFixed) emit('audit:clean')
  }

  const policy = { Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: actions.length === 1 ? actions[0] : actions, Resource: resource }] }

  return (
    <div className="special-workspace cloud-workspace">
      <header><div><Cloud size={20} /><b>Cloud console</b></div><span>sandbox account · 1111-2222-3333</span></header>
      <div className="request-tabs" role="tablist">
        {([['iam', 'IAM policy', iamFixed], ['bucket', 'Storage bucket', bucketFixed], ['sg', 'Security group', sgFixed]] as const).map(([id, label, ok]) => <button type="button" role="tab" aria-selected={tab === id} key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label} {ok && <Check size={12} />}</button>)}
      </div>

      {tab === 'iam' && <div className="request-split">
        <div>
          <h4>ACTIONS · reporting-role</h4>
          {allActions.map(action => <label className="check-row" key={action}><input type="checkbox" checked={actions.includes(action)} onChange={() => setActions(current => current.includes(action) ? current.filter(item => item !== action) : [...current, action])} />{action}</label>)}
          <label className="ws-label" htmlFor="iam-resource">Resource</label>
          <select id="iam-resource" value={resource} onChange={event => setResource(event.target.value)}>{resources.map(item => <option key={item}>{item}</option>)}</select>
        </div>
        <div><h4>POLICY DOCUMENT</h4><pre className="ws-code">{JSON.stringify(policy, null, 2)}</pre></div>
      </div>}

      {tab === 'bucket' && <div className="ws-card">
        <h4>s3://acme-reports · 1,204 objects · quarterly financials</h4>
        <label className="check-row"><input type="checkbox" checked={blockPublic} onChange={event => setBlockPublic(event.target.checked)} />Block all public access</label>
        <label className="ws-label" htmlFor="bucket-acl">Object ACL</label>
        <select id="bucket-acl" value={acl} onChange={event => setAcl(event.target.value)}><option value="public-read">public-read</option><option value="authenticated-read">authenticated-read</option><option value="private">private</option></select>
        <p className={`ws-feedback ${bucketFixed ? 'ok' : 'warn'}`}>{bucketFixed ? 'Anonymous GET now returns 403 AccessDenied.' : 'Anonymous GET https://acme-reports.storage.example/q3.pdf → 200 OK'}</p>
      </div>}

      {tab === 'sg' && <table className="ws-table">
        <caption>sg-web · inbound rules</caption>
        <thead><tr><th>Port</th><th>Source</th><th>Description</th><th /></tr></thead>
        <tbody>{sg.map(rule => <tr key={rule.id} className={rule.port === '22' && rule.source === '0.0.0.0/0' ? 'flagged-bad' : ''}>
          <td>{rule.port}</td>
          <td><label><span className="visually-hidden">Source for port {rule.port}</span><select value={rule.source} onChange={event => setSg(current => current.map(item => item.id === rule.id ? { ...item, source: event.target.value } : item))}>{['0.0.0.0/0', '10.0.0.0/16', '10.8.0.0/16'].map(item => <option key={item}>{item}</option>)}</select></label></td>
          <td>{rule.note}</td>
          <td><button type="button" className="icon-button" aria-label={`Delete rule for port ${rule.port}`} onClick={() => setSg(current => current.filter(item => item.id !== rule.id))}><Trash2 size={13} /></button></td>
        </tr>)}</tbody>
      </table>}

      <div className="ws-actions"><button type="button" className="button compact primary" onClick={runAudit}>Run security audit</button></div>
      {audit && <ul className="sim-results">{audit.map(item => <li key={item.text} className={item.ok ? 'pass' : 'fail'}>{item.ok ? <Check size={14} /> : <X size={14} />}<span>{item.text}</span></li>)}</ul>}
    </div>
  )
}
