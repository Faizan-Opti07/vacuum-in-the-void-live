import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@/shared/api'
import { useServerAction } from '@/shared/useServerData'
import { attacks, isOutside, isTaken, outcomeText, weaknesses, type AttackResult, type AttackType, type Topology } from './network'

interface Props { net: Topology; token: string; result: AttackResult | null; show: (result: AttackResult) => void; start: () => void; healed: () => void }

export function AttackPanel({ net, token, result, show, start, healed }: Props) {
  const { busy, error, run } = useServerAction()
  const [type, setType] = useState<AttackType>(result?.attack_type ?? 'PORT_SCAN')
  const [from, setFrom] = useState(result?.attacker.device_id ?? '')
  const [to, setTo] = useState(result?.target.device_id ?? '')
  const [port, setPort] = useState('')
  const [strong, setStrong] = useState(false)
  const [login, setLogin] = useState(false)

  const sources = type === 'LATERAL_MOVE' ? net.devices.filter(isTaken) : net.devices
  // A choice that is not on the list any more falls back to the most likely one.
  const attacker = sources.find(item => item.device_id === from) ?? sources.find(item => item.device_type === 'PC' && isOutside(item.ip_address)) ?? sources.find(item => item.device_type === 'PC') ?? sources[0]
  const targets = net.devices.filter(item => item !== attacker)
  const target = targets.find(item => item.device_id === to) ?? targets.find(item => item.device_type === 'SERVER') ?? targets.find(item => item.device_type === 'DATABASE') ?? targets[0]
  const services = net.services.filter(item => item.device_id === target?.device_id)
  const service = services.find(item => item.service_id === port)
  const usesWeakness = type === 'EXPLOIT' || type === 'LATERAL_MOVE'
  const needsLogin = usesWeakness && services.some(item => item.cve_id && weaknesses[item.cve_id]?.needsLogin)

  const resultRef = useRef<HTMLHeadingElement>(null)
  const isNew = useRef(false)
  useEffect(() => { if (result && isNew.current) { isNew.current = false; resultRef.current?.focus({ preventScroll: true }); resultRef.current?.scrollIntoView({ block: 'nearest' }) } }, [result])

  function attack(event: FormEvent) {
    event.preventDefault()
    if (!attacker || !target) return
    start()
    void run('attack', async () => {
      const params = {
        ...(service && type !== 'PORT_SCAN' && { port: service.port_number, protocol: service.protocol }),
        ...(type === 'BRUTE_FORCE' && { password_strength: strong ? 'strong' : 'weak' }),
        ...(needsLogin && { has_credentials: login }),
      }
      const next = await api<AttackResult>(`/networks/${net.network.network_id}/simulations`, { method: 'POST', token, body: { attack_type: type, attacker_device_id: attacker.device_id, target_device_id: target.device_id, params } })
      isNew.current = true
      show(next)
    })
  }

  if (net.devices.length < 2) return <><h2>Attack your network</h2><p>An attack needs two devices: one it starts from and one it goes to. Add them first.</p></>
  const taken = net.devices.filter(item => item.security_status !== 'SECURE').length
  return (
    <>
      <h2>Attack your network</h2>
      <form className="net-form" onSubmit={attack}>
        <label className="net-field"><span>Attack</span><select value={type} onChange={event => setType(event.target.value as AttackType)}>{(Object.keys(attacks) as AttackType[]).map(key => <option key={key} value={key}>{attacks[key].name}</option>)}</select></label>
        <p>{attacks[type].about}</p>
        {attacker ? <>
          <div className="net-pair">
            <label className="net-field"><span>From</span><select value={attacker.device_id} onChange={event => setFrom(event.target.value)}>{sources.map(item => <option key={item.device_id} value={item.device_id}>{item.device_name}</option>)}</select></label>
            <label className="net-field"><span>To</span><select value={target?.device_id} onChange={event => setTo(event.target.value)}>{targets.map(item => <option key={item.device_id} value={item.device_id}>{item.device_name}</option>)}</select></label>
          </div>
          {type !== 'PORT_SCAN' && services.length > 0 && <label className="net-field"><span>Service</span><select value={service?.service_id ?? ''} onChange={event => setPort(event.target.value)}><option value="">The first one that fits</option>{services.map(item => <option key={item.service_id} value={item.service_id}>{item.service_name} ({item.protocol} {item.port_number})</option>)}</select></label>}
          {type === 'BRUTE_FORCE' && <label className="net-check"><input type="checkbox" checked={strong} onChange={event => setStrong(event.target.checked)} />The login has a strong password</label>}
          {needsLogin && <label className="net-check"><input type="checkbox" checked={login} onChange={event => setLogin(event.target.checked)} />The attacker already has a password</label>}
          <button className="button primary" disabled={busy !== null}>{busy === 'attack' ? 'Running…' : 'Run and save'}</button>
        </> : <p>No device has been taken over yet. Take one over with “{attacks.EXPLOIT.name}” or “{attacks.BRUTE_FORCE.name}” first.</p>}
        {error && <p className="action-error" role="alert">{error}</p>}
      </form>

      {result && <Result result={result} titleRef={resultRef} />}

      {taken > 0 && <div className="network-remove"><p>{taken} device{taken === 1 ? ' still shows' : 's still show'} the mark of an earlier attack. Saved simulations stay when you clear the marks.</p><button type="button" className="button secondary compact" disabled={busy !== null} onClick={() => void run('reset', async () => { await api(`/networks/${net.network.network_id}/reset-devices`, { method: 'POST', token }); healed() })}>Clear the marks</button></div>}
    </>
  )
}

function Result({ result, titleRef }: { result: AttackResult; titleRef: RefObject<HTMLHeadingElement | null> }) {
  const routed = result.path.length > 0
  const { text, tone } = outcomeText(result.attack_type, result.final_result, routed)
  const { reachability, applicability, preconditions } = result.stages
  const stages = [['Did it get there?', reachability], ['Was there a weakness?', applicability], ['Did the attack work?', preconditions]] as const
  return (
    <section className={`net-result ${tone}`}>
      <h3 ref={titleRef} tabIndex={-1}>{text}</h3>
      <dl>{stages.map(([question, stage]) => <div key={question}><dt>{question} <b>{stage.passed === null ? 'Not tried' : stage.passed ? 'Yes' : 'No'}</b></dt>{stage.passed !== null && <dd>{stage.reason}</dd>}</div>)}</dl>
      <p>Saved. {result.final_result === 'BLOCKED' ? 'It counts for two tasks of' : 'It counts for a task of'} <Link to="/mission">today’s mission</Link> and for a <Link to="/certificates">certificate</Link>.</p>
      <details><summary>Step by step</summary><Steps steps={result.steps} /></details>
    </section>
  )
}

export function Steps({ steps }: { steps: AttackResult['steps'] }) {
  return <ol className="net-steps">{steps.map(step => <li key={step.step_number} className={step.action_taken === 'BLOCKED' ? 'blocked' : step.action_taken === 'EXPLOITED' ? 'exploited' : ''}>{step.details}</li>)}</ol>
}
