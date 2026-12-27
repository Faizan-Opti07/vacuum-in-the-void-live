import { Check, ExternalLink, HelpCircle, Radar, RotateCcw, ScrollText, ShieldCheck, TriangleAlert, Unplug } from 'lucide-react'
import { useState } from 'react'
import { criticalPorts, findService, TARGET_IP, targetServices } from '@/features/labs/scenarios/target'
import { LabShell } from '@/features/labs/terminal/LabShell'
import { createTarget, type Target } from '@/features/labs/terminal/packs/target'
import type { WorkspaceProps } from './types'
import './live.css'

/** Practice target: the front of a server where every port is a button. The buttons type commands into the terminal below. */
export function TargetWorkspace({ emit }: WorkspaceProps) {
  const [{ target, shell }] = useState(createTarget)
  return <LabShell create={() => shell} emit={emit} board={type => <TargetBoard target={target} type={type} />} />
}

function TargetBoard({ target, type }: { target: Target; type: (line: string) => void }) {
  const [port, setPort] = useState<number | null>(null)
  const service = port === null ? undefined : findService(port)
  const repaired = criticalPorts.filter(item => target.fixed.has(item)).length
  const steps = [
    { name: 'Read the rules', done: target.rulesRead },
    { name: 'Scan', done: target.scanned },
    { name: 'Prove one', done: target.proven.size > 0 },
    { name: `Fix ${repaired}/${criticalPorts.length}`, done: repaired === criticalPorts.length },
    { name: 'Test again', done: target.retested },
  ]
  const busy = target.inside
  return (
    <section className="special-workspace live-board" aria-label="Target server">
      <header><div><Radar size={20} /><b>Practice target</b></div><span>{TARGET_IP} · the only machine in scope</span></header>
      <ol className="live-steps">{steps.map((step, index) => <li key={index} className={step.done ? 'done' : ''}>{step.done ? <Check size={13} /> : <i>{index + 1}</i>}{step.name}</li>)}</ol>
      <div className="ws-actions">
        <button type="button" className="button compact secondary" disabled={busy} onClick={() => type('cat scope.txt')}><ScrollText size={14} />Read the rules</button>
        <button type="button" className="button compact primary" disabled={busy} onClick={() => type(`nmap -sV ${TARGET_IP}`)}><Radar size={14} />{target.scanned ? 'Scan again' : 'Scan the target'}</button>
        {target.fixed.size > 0 && <button type="button" className="button compact secondary" disabled={busy} onClick={() => type('restore')}><RotateCcw size={14} />Restore the snapshot</button>}
        {busy && <span className="ws-muted">A session is open. Type exit in the terminal to use the board again.</span>}
      </div>

      <div className="target-front" data-known={target.scanned || undefined}>
        {targetServices.map(item => {
          const state = !target.scanned ? 'unknown' : target.fixed.has(item.port) ? 'fixed' : item.critical && target.checked.has(item.port) ? 'critical' : 'open'
          return (
            <button type="button" key={item.port} className={`target-port ${state}`} aria-pressed={port === item.port} disabled={!target.scanned} onClick={() => setPort(item.port)}>
              <i aria-hidden="true" /><b>{target.scanned ? item.port : '···'}</b><small>{state === 'unknown' ? 'not scanned' : state === 'fixed' ? 'closed' : item.name}</small>
            </button>
          )
        })}
      </div>

      {!target.scanned && <p className="ws-muted">You see a server with thirteen doors. Scan it to find out what is behind them.</p>}
      {target.scanned && !service && <p className="ws-muted">Click a port to look at the service behind it.</p>}
      {service && (
        <div className="ws-card target-detail">
          <h4>{service.port}/tcp · {service.version}</h4>
          {target.fixed.has(service.port) ? <p className="safe-text"><ShieldCheck size={15} />Fixed. Scan again to prove it.</p>
            : !target.checked.has(service.port) ? <button type="button" className="button compact secondary" disabled={busy} onClick={() => type(`nc -nv ${TARGET_IP} ${service.port}`)}><HelpCircle size={14} />Look at this service</button>
            : <>
                <p className={service.critical ? 'danger-text' : undefined}>{service.critical && <TriangleAlert size={15} />}{service.weakness}</p>
                {service.fixes ? <div className="target-fixes" role="group" aria-label={`How do you fix port ${service.port}?`}><b>How would you fix it?</b>{service.fixes.map((item, index) => <button type="button" key={item.text} disabled={busy} onClick={() => type(`fix ${service.port} ${'abc'[index]}`)}>{item.text}</button>)}</div> : <p className="ws-muted">Write this one in the report. In this lab you repair the ones that give away the whole machine.</p>}
              </>}
        </div>
      )}

      <details className="target-home">
        <summary><Unplug size={15} />Practise on the real Metasploitable 2 at home, safely</summary>
        <ol>
          <li>Get it only from <a href="https://docs.rapid7.com/metasploit/metasploitable-2/" target="_blank" rel="noreferrer">Rapid7, the company that makes it<ExternalLink size={12} /></a>. It is a virtual machine that is weak on purpose.</li>
          <li>Open it in VirtualBox or VMware and set its network to <b>host-only</b>. Never use bridged, and never forward a port to it.</li>
          <li>Take a snapshot first, so you can go back after every exercise.</li>
          <li>Check that it cannot reach the Internet, and switch it off when you stop.</li>
        </ol>
        <p>Rapid7 says it plainly: never expose this machine to a network you do not trust.</p>
      </details>
    </section>
  )
}
