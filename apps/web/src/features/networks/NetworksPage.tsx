import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { DataNotice, SignInFirst } from '@/features/auth/AccountNotice'
import { useAuth } from '@/features/auth/AuthProvider'
import { api } from '@/shared/api'
import { useServerAction, useServerData } from '@/shared/useServerData'
import { example, type Device, type NetworkInfo, type NetworkRow } from './network'
import './networks.css'

export function NetworksPage() {
  const { user, token } = useAuth()
  return (
    <main className="page networks-page">
      <header className="page-heading"><div><h1>My networks</h1><p>Build a network, protect it with a firewall, then attack it yourself.</p></div></header>
      {user && token ? <NetworksView token={token} /> : <SignInFirst><h2>Networks are saved in an account</h2><p>The server keeps your networks and every attack you run on them. They count for the daily mission and for a certificate.</p></SignInFirst>}
    </main>
  )
}

/** Saves the example piece by piece. If one piece fails, the unfinished network is removed again. */
async function buildExample(network: NetworkInfo, token: string) {
  const path = `/networks/${network.network_id}`
  const post = <T,>(to: string, body: unknown) => api<T>(to, { method: 'POST', token, body })
  try {
    const ids: string[] = []
    for (const device of example.devices) ids.push((await post<Device>(`${path}/devices`, device)).device_id)
    for (const [from, to] of example.cables) await post(`${path}/connections`, { source_device_id: ids[from], target_device_id: ids[to] })
    for (const { on, ...service } of example.services) await post(`/devices/${ids[on]}/services`, service)
  } catch (problem) {
    await api(path, { method: 'DELETE', token }).catch(() => undefined)
    throw problem
  }
}

function NetworksView({ token }: { token: string }) {
  const [networks, reload] = useServerData<NetworkRow[]>('/networks', token)
  const { busy, error, run } = useServerAction()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [start, setStart] = useState<'example' | 'empty'>('example')

  if (networks.state !== 'ready') return <DataNotice data={networks} what="a place to build networks" reload={reload} />

  function create(event: FormEvent) {
    event.preventDefault()
    void run('create', async () => {
      const network = await api<NetworkInfo>('/networks', { method: 'POST', token, body: { name: name.trim(), ...(start === 'example' && { description: example.description }) } })
      if (start === 'example') await buildExample(network, token)
      navigate(`/networks/${network.network_id}`)
    })
  }

  return (
    <div className="networks-columns">
      <section className="panel networks-list" aria-labelledby="networks-heading">
        <h2 id="networks-heading">Saved networks</h2>
        {networks.data.length ? <ul>{networks.data.map(item => (
          <li key={item.network_id}>
            <Link to={`/networks/${item.network_id}`}><b>{item.name}</b><span>{item.device_count} device{item.device_count === 1 ? '' : 's'}, made on {new Date(item.created_at).toLocaleDateString('en', { day: 'numeric', month: 'long' })}</span></Link>
            <span className="networks-score">{item.security_score === null ? 'Not checked yet' : <>Score <b>{item.security_score}</b></>}</span>
          </li>
        ))}</ul> : <p>You have no networks yet.</p>}
      </section>

      <form className="panel networks-new" onSubmit={create}>
        <h2>New network</h2>
        <label className="net-field"><span>Name</span><input value={name} maxLength={100} required autoComplete="off" onChange={event => setName(event.target.value)} /></label>
        <fieldset>
          <legend>Start with</legend>
          <label><input type="radio" name="start" checked={start === 'example'} onChange={() => setStart('example')} /><span><b>A small office</b>Two outside PCs, a router, a web server and a database. Nothing protects it yet.</span></label>
          <label><input type="radio" name="start" checked={start === 'empty'} onChange={() => setStart('empty')} /><span><b>An empty table</b>You place every device yourself.</span></label>
        </fieldset>
        <button className="button primary" disabled={busy !== null || !name.trim()}>{busy ? 'Building…' : 'Create network'}</button>
        {error && <p className="action-error" role="alert">{error}</p>}
      </form>
    </div>
  )
}
