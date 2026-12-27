import { Check, FileCode2, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { challenges, type CodeChallenge } from '../scenarios/secureCode'
import type { WorkspaceProps } from './types'

export function SecureCodeWorkspace({ emit }: WorkspaceProps) {
  const [active, setActive] = useState<CodeChallenge['id']>('sqli')
  const [fixed, setFixed] = useState<string[]>([])
  return (
    <div className="special-workspace code-workspace">
      <header><div><FileCode2 size={20} /><b>Code review</b></div><span>{fixed.length} of {challenges.length} fixed</span></header>
      <div className="request-tabs" role="tablist">{challenges.map(item => <button type="button" role="tab" aria-selected={active === item.id} key={item.id} className={active === item.id ? 'active' : ''} onClick={() => setActive(item.id)}>{fixed.includes(item.id) && <Check size={13} />}{item.label}</button>)}</div>
      {challenges.map(item => <div key={item.id} hidden={active !== item.id}><Challenge challenge={item} onFixed={() => { setFixed(current => [...current, item.id]); emit(`code:${item.id}`) }} /></div>)}
    </div>
  )
}

function Challenge({ challenge, onFixed }: { challenge: CodeChallenge; onFixed: () => void }) {
  const [line, setLine] = useState<number | null>(null)
  const [choice, setChoice] = useState('')
  const found = line === challenge.bad
  const picked = challenge.fixes.find(item => item.id === choice)
  const fixed = picked?.right ?? false

  function choose(id: string) {
    if (fixed) return
    setChoice(id)
    if (challenge.fixes.find(item => item.id === id)?.right) onFixed()
  }

  return (
    <>
      <div className={`attack-result ${fixed ? 'safe' : 'danger'}`} role="status">{fixed ? <ShieldCheck size={17} /> : <ShieldAlert size={17} />}<div><small>Attack test</small><code>{challenge.attack}</code></div><b key={String(fixed)}>{fixed ? challenge.result.after : challenge.result.before}</b></div>
      <div className="code-view" aria-label={`${challenge.file}. Choose the vulnerable line`}>
        <header>{challenge.file}</header>
        {challenge.lines.map((text, index) => (
          <button type="button" key={index} disabled={found} className={line === index ? (found ? (fixed ? 'patched' : 'found') : 'miss') : ''} onClick={() => setLine(index)}><i>{index + 1}</i><code>{fixed && index === challenge.bad ? `  ${picked!.code}` : text}</code></button>
        ))}
      </div>
      {!found && <p className="ws-muted">{line === null ? 'Click the line that causes the problem.' : `Not that line. ${challenge.lineHint}`}</p>}
      {found && <div className="ws-card">
        <h4>Which change really fixes it?</h4>
        <div className="fix-list">{challenge.fixes.map(item => <button type="button" key={item.id} aria-pressed={choice === item.id} disabled={fixed && !item.right} className={choice === item.id ? (item.right ? 'right' : 'wrong') : ''} onClick={() => choose(item.id)}><code>{item.code}</code></button>)}</div>
        {picked && <p className={`ws-feedback ${picked.right ? 'ok' : 'warn'}`} role="status">{picked.why}</p>}
      </div>}
    </>
  )
}
