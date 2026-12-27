import { ArrowDown, ArrowUp, Check, Globe, Play, Radar, Server, ShieldCheck, X } from 'lucide-react'
import { useState, type CSSProperties, type FormEvent } from 'react'
import { changeDmz, dmzEvents, readDmz, startDmz, type Zone } from '@/features/labs/scenarios/dmz'
import { changeRecon, readRecon, reconEvents, startRecon } from '@/features/labs/scenarios/enumeration'
import { enumHosts as hosts, maskInfo, subnetQuestions as questions, type Service } from '@/features/labs/scenarios/network'
import { changeSubnets, readSubnets, startSubnets, subnetEvents } from '@/features/labs/scenarios/subnet'
import { useSharedReducer } from '@/features/team/useShared'
import type { WorkspaceProps } from './types'

export function NetworkWorkspace(props: WorkspaceProps) {
  if (props.lab.slug === 'network-enumeration') return <EnumerationWorkspace {...props} />
  if (props.lab.slug === 'subnetting-lab') return <SubnettingWorkspace {...props} />
  return <DmzWorkspace {...props} />
}

/* ------------------------------------------------------------------ */
/* Build a DMZ                                                         */
/* ------------------------------------------------------------------ */

function DmzWorkspace({ emit }: WorkspaceProps) {
  const [{ webZone, rules, results, runs }, act] = useSharedReducer({
    channel: 'dmz', start: startDmz, reduce: changeDmz, read: readDmz,
    after: (action, state) => dmzEvents(action, state).forEach(emit),
  })
  const setZone = (zone: Zone) => act({ do: 'zone', zone })

  return (
    <div className="special-workspace net-workspace">
      <header><div><ShieldCheck size={20} /><b>Firewall designer</b></div><span>edge-fw · first match wins</span></header>
      <div className="zone-map">
        <div className="zone zone-internet"><span>INTERNET</span><div className="node"><Globe size={18} />Customers / attacker</div></div>
        <div className="zone zone-dmz"><span>DMZ</span>{webZone === 'dmz' && <WebNode zone={webZone} onChange={setZone} />}</div>
        <div className="zone zone-lan"><span>INTERNAL LAN</span>{webZone === 'lan' && <WebNode zone={webZone} onChange={setZone} />}<div className="node"><Server size={18} />db-01 · 10.0.2.10</div></div>
      </div>

      <table className="ws-table fw-table">
        <thead><tr><th>#</th><th>Source</th><th>Destination</th><th>Port</th><th>Action</th><th><span className="visually-hidden">Order</span></th></tr></thead>
        <tbody>{rules.map((rule, index) => (
          <tr key={rule.id}>
            <td>{index + 1}</td><td>{rule.src}</td><td>{rule.dst}</td><td>{rule.port}</td>
            <td><button type="button" className={`action-toggle ${rule.action.toLowerCase()}`} onClick={() => act({ do: 'toggle', rule: rule.id })} aria-label={`Rule ${index + 1}: ${rule.action}. Toggle`}>{rule.action}</button></td>
            <td className="order-cell"><button type="button" className="icon-button" aria-label={`Move rule ${index + 1} up`} onClick={() => act({ do: 'move', rule: rule.id, by: -1 })} disabled={index === 0}><ArrowUp size={13} /></button><button type="button" className="icon-button" aria-label={`Move rule ${index + 1} down`} onClick={() => act({ do: 'move', rule: rule.id, by: 1 })} disabled={index === rules.length - 1}><ArrowDown size={13} /></button></td>
          </tr>
        ))}</tbody>
      </table>

      <div className="ws-actions"><button type="button" className="button compact primary" onClick={() => act({ do: 'simulate' })}><Play size={14} fill="currentColor" />Simulate traffic</button><button type="button" className="button compact secondary" onClick={() => act({ do: 'reset' })}>Reset design</button></div>

      {results && <ul className="sim-results" key={runs}>{results.map((item, index) => (
        <li key={item.flow.label} className={item.pass ? 'pass' : 'fail'} style={{ '--delay': `${index * 0.35}s` } as CSSProperties}>
          {item.pass ? <Check size={14} /> : <X size={14} />}
          <span>{item.flow.label}</span>
          <code>{item.action}{item.rule ? ` · rule ${item.rule}` : ' · default'}</code>
          <small>{item.reason ?? `Expected ${item.flow.expect}`}</small>
          <span className={`flow-lane ${item.action.toLowerCase()}`} aria-hidden="true"><em>{item.flow.src}</em><i><b /></i><em>{item.flow.dst}</em></span>
        </li>
      ))}</ul>}
    </div>
  )
}

function WebNode({ zone, onChange }: { zone: Zone; onChange: (zone: Zone) => void }) {
  return (
    <div className="node node-web">
      <Server size={18} />web-01 · public site
      <label><span className="visually-hidden">web-01 zone</span><select value={zone} onChange={event => onChange(event.target.value as Zone)}><option value="lan">Zone: LAN</option><option value="dmz">Zone: DMZ</option></select></label>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Network enumeration                                                 */
/* ------------------------------------------------------------------ */

function EnumerationWorkspace({ emit }: WorkspaceProps) {
  const [{ discovered, scanned, findings, log }, act] = useSharedReducer({
    channel: 'enum', start: startRecon, reduce: changeRecon, read: readRecon,
    after: action => reconEvents(action).forEach(emit),
  })
  // What is open on the screen stays private to each learner.
  const [target, setTarget] = useState('10.10.24.0/24')
  const [selected, setSelected] = useState<string | null>(null)
  const [banner, setBanner] = useState<Service | null>(null)

  function discover(event: FormEvent) {
    event.preventDefault()
    act({ do: 'discover', target: target.trim() })
  }

  const host = hosts.find(item => item.ip === selected)

  return (
    <div className="special-workspace net-workspace">
      <header><div><Radar size={20} /><b>Recon console</b></div><span>Authorized range · 10.10.24.0/24</span></header>
      <form className="request-line" onSubmit={discover}>
        <label className="grow"><span className="visually-hidden">Target</span><input value={target} maxLength={60} onChange={event => setTarget(event.target.value)} spellCheck={false} /></label>
        <button type="submit" className="button compact primary">Host discovery</button>
      </form>
      <div className="enum-grid">
        <div>
          <h4 className="ws-subhead">Hosts</h4>
          {discovered.length ? hosts.filter(item => discovered.includes(item.ip)).map(item => <button type="button" key={item.ip} className={`host-row ${selected === item.ip ? 'active' : ''}`} onClick={() => { setSelected(item.ip); setBanner(null) }}><Server size={14} />{item.ip}<small>{item.name}</small></button>) : <p className="ws-muted">Run host discovery first.</p>}
        </div>
        <div>
          <h4 className="ws-subhead">Services {host && `· ${host.ip}`}</h4>
          {host ? <>
            {!scanned.includes(host.ip) && <button type="button" className="button compact secondary" onClick={() => act({ do: 'scan', ip: host.ip })}>Service scan</button>}
            {scanned.includes(host.ip) && host.services.map(service => <button type="button" key={service.port} className={`host-row ${banner === service ? 'active' : ''}`} onClick={() => { setBanner(service); act({ do: 'banner', ip: host.ip, port: service.port }) }}>{service.port}/tcp<small>{service.name}</small></button>)}
          </> : <p className="ws-muted">Select a host.</p>}
          {banner && host && <div className="ws-card"><code>{banner.banner}</code><button type="button" className="button compact primary" disabled={findings.includes(banner.banner)} onClick={() => act({ do: 'finding', ip: host.ip, port: banner.port })}>Add to findings</button>{banner.finding === 'vsftpd' && <small className="ws-muted">vsFTPd 2.3.4 shipped with a known backdoor (CVE-2011-2523).</small>}</div>}
        </div>
      </div>
      {findings.length > 0 && <div className="ws-card"><h4>Findings log</h4><ul className="finding-list">{findings.map(item => <li key={item}>{item}</li>)}</ul></div>}
      <pre className="ws-code scan-log">{log.join('\n')}</pre>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Subnetting                                                          */
/* ------------------------------------------------------------------ */

function SubnettingWorkspace({ emit }: WorkspaceProps) {
  const [{ cidr, checked }, act] = useSharedReducer({
    channel: 'subnet', start: startSubnets, reduce: changeSubnets, read: readSubnets,
    after: (action, state) => {
      subnetEvents(action, state).forEach(emit)
      if (action.do === 'check') setDrafts(({ [action.id]: _done, ...rest }) => rest)
    },
  })
  /** What is being typed. It is shared when it is checked. */
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const info = maskInfo(cidr)
  const result = (id: string) => id in drafts ? undefined : checked[id]?.right

  return (
    <div className="special-workspace net-workspace">
      <header><div><ShieldCheck size={20} /><b>Subnet workbench</b></div><span>IPv4 · CIDR</span></header>
      <div className="ws-card">
        <label className="ws-label" htmlFor="cidr-range">Prefix length: /{cidr}</label>
        <input id="cidr-range" type="range" min={8} max={30} value={cidr} onChange={event => act({ do: 'cidr', cidr: Number(event.target.value) }, 'cidr')} />
        <div className="mask-bits" aria-label="Subnet mask in binary">{info.bits.split('').map((bit, index) => <i key={index} className={bit === '1' ? 'net' : bit === '.' ? 'dot' : 'host'}>{bit}</i>)}</div>
        <div className="evidence-meta"><span>Mask</span><code>{info.mask}</code><span>Block size</span><code>{info.block} (octet {info.octet})</code><span>Usable hosts</span><code>{info.hostsCount.toLocaleString()}</code></div>
      </div>
      {questions.map(item => (
        <form key={item.id} className={`subnet-q ${result(item.id) === true ? 'right' : result(item.id) === false ? 'wrong' : ''}`} onSubmit={event => { event.preventDefault(); act({ do: 'check', id: item.id, answer: drafts[item.id] ?? checked[item.id]?.answer ?? '' }) }}>
          <label htmlFor={`subnet-${item.id}`}>{item.prompt}</label>
          <div className="request-line"><input id={`subnet-${item.id}`} className="grow" maxLength={40} value={drafts[item.id] ?? checked[item.id]?.answer ?? ''} onChange={event => setDrafts(current => ({ ...current, [item.id]: event.target.value }))} placeholder={item.id === 'q3' ? 'e.g. 10.0.0.64/26' : 'e.g. 192.168.10.0'} spellCheck={false} autoComplete="off" /><button type="submit" className="button compact primary">Check</button></div>
          {result(item.id) === true && <small className="safe-text">Correct</small>}
          {result(item.id) === false && <small className="danger-text">Not quite. Use the block size above.</small>}
        </form>
      ))}
    </div>
  )
}
