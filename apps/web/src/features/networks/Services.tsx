import { X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api } from '@/shared/api'
import { useServerAction } from '@/shared/useServerData'
import type { Change } from './BuildPanel'
import { readyServices, weaknesses, type Device, type NewService, type Protocol, type Service, type Topology } from './network'

const OTHER = 'other'
const blank: NewService = { service_name: '', service_version: '', port_number: 8000, protocol: 'TCP', cve_id: null }

/** What a device runs. A service with a known weakness is what attacks look for. */
export function Services({ net, token, device, change }: { net: Topology; token: string; device: Device; change: Change }) {
  const { busy, error, run } = useServerAction()
  const own = net.services.filter(item => item.device_id === device.device_id)
  const [choice, setChoice] = useState('')
  const [draft, setDraft] = useState<NewService>(blank)
  const edit = (part: Partial<NewService>) => setDraft(current => ({ ...current, ...part }))
  const taken = choice !== '' && own.some(item => item.port_number === draft.port_number && item.protocol === draft.protocol)

  function pick(value: string) {
    setChoice(value)
    setDraft(value === OTHER || value === '' ? blank : readyServices[Number(value)])
  }
  function add(event: FormEvent) {
    event.preventDefault()
    void run('add', async () => {
      const saved = await api<Service>(`/devices/${device.device_id}/services`, { method: 'POST', token, body: { ...draft, service_name: draft.service_name.trim(), service_version: draft.service_version.trim() } })
      change(current => ({ ...current, services: [...current.services, saved].sort((a, b) => a.port_number - b.port_number) }))
      pick('')
    })
  }
  function update(service: Service, fixed: string) {
    void run('update', async () => {
      const saved = await api<Service>(`/services/${service.service_id}`, { method: 'PUT', token, body: { service_version: fixed, cve_id: null, is_vulnerable: false } })
      change(current => ({ ...current, services: current.services.map(item => item.service_id === saved.service_id ? saved : item) }))
    })
  }
  function remove(service: Service) {
    void run('remove', async () => {
      await api(`/services/${service.service_id}`, { method: 'DELETE', token })
      change(current => ({ ...current, services: current.services.filter(item => item !== service) }))
    })
  }

  return (
    <section>
      <h3>Services</h3>
      {own.length ? <ul className="net-items">{own.map(item => {
        const weakness = item.cve_id ? weaknesses[item.cve_id] : undefined
        return (
          <li key={item.service_id}>
            <span>{item.service_name} {item.service_version}<small>{item.protocol} {item.port_number}{item.is_vulnerable && <em>{weakness?.name ?? 'Weakness'}{item.cve_id && `, ${item.cve_id}`}</em>}</small></span>
            {weakness && <button type="button" className="button secondary compact" disabled={busy !== null} aria-label={`Update ${item.service_name} to ${weakness.fixed}`} onClick={() => update(item, weakness.fixed)}>Update</button>}
            <button type="button" className="net-icon" aria-label={`Remove ${item.service_name} on port ${item.port_number}`} disabled={busy !== null} onClick={() => remove(item)}><X size={16} /></button>
          </li>
        )
      })}</ul> : <p>Nothing runs here, so there is nothing to attack.</p>}
      <form className="net-form" onSubmit={add}>
        <label className="net-field"><span>Add a service</span>
          <select value={choice} onChange={event => pick(event.target.value)}>
            <option value="">Choose a service</option>
            <optgroup label="With a known weakness">{readyServices.map((item, i) => item.cve_id && <option key={i} value={i}>{item.service_name} {item.service_version} ({weaknesses[item.cve_id].name})</option>)}</optgroup>
            <optgroup label="Up to date">{readyServices.map((item, i) => !item.cve_id && <option key={i} value={i}>{item.service_name} {item.service_version}</option>)}</optgroup>
            <option value={OTHER}>Something else</option>
          </select>
        </label>
        {choice === OTHER && <>
          <div className="net-pair">
            <label className="net-field"><span>Service name</span><input value={draft.service_name} maxLength={50} required onChange={event => edit({ service_name: event.target.value })} /></label>
            <label className="net-field"><span>Version</span><input value={draft.service_version} maxLength={50} required onChange={event => edit({ service_version: event.target.value })} /></label>
          </div>
          <label className="net-field"><span>Known weakness</span><select value={draft.cve_id ?? ''} onChange={event => edit({ cve_id: event.target.value || null })}><option value="">None</option>{Object.entries(weaknesses).map(([cve, item]) => <option key={cve} value={cve}>{item.name}, {cve}</option>)}</select></label>
        </>}
        {choice !== '' && <div className="net-line">
          <label className="net-field"><span>Port</span><input type="number" min={1} max={65535} required value={draft.port_number || ''} onChange={event => edit({ port_number: event.target.valueAsNumber || 0 })} /></label>
          {choice === OTHER && <label className="net-field"><span>Protocol</span><select value={draft.protocol} onChange={event => edit({ protocol: event.target.value as Protocol })}><option>TCP</option><option>UDP</option></select></label>}
          <button className="button secondary" disabled={busy !== null || taken}>Add</button>
        </div>}
        {taken && <p className="action-error">{draft.protocol} {draft.port_number} is already in use on this device.</p>}
        {error && <p className="action-error" role="alert">{error}</p>}
      </form>
    </section>
  )
}
