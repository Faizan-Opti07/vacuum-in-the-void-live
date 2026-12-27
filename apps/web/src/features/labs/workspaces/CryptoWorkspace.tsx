import { KeyRound } from 'lucide-react'
import { useState } from 'react'
import { bitDifference, sha256 } from '@/shared/sha256'
import { CAESAR_KEY, CAESAR_PLAIN, HASH_SAMPLE, isOneEdit, leakedUsers, shift } from '../scenarios/crypto'
import type { WorkspaceProps } from './types'

type Tab = 'hash' | 'cipher' | 'salt'
const original = sha256(HASH_SAMPLE)
const cipherText = shift(CAESAR_PLAIN, CAESAR_KEY)

export function CryptoWorkspace({ emit }: WorkspaceProps) {
  const [tab, setTab] = useState<Tab>('hash')
  return (
    <div className="special-workspace crypto-workspace">
      <header><div><KeyRound size={20} /><b>Crypto bench</b></div><span>Real SHA-256, calculated in your browser</span></header>
      <div className="request-tabs" role="tablist">
        {([['hash', 'Hashing'], ['cipher', 'Cipher'], ['salt', 'Passwords']] as const).map(([id, label]) => <button type="button" role="tab" aria-selected={tab === id} key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      {/* All stay mounted so switching tabs never loses work. */}
      <div hidden={tab !== 'hash'}><HashPanel emit={emit} /></div>
      <div hidden={tab !== 'cipher'}><CipherPanel emit={emit} /></div>
      <div hidden={tab !== 'salt'}><SaltPanel emit={emit} /></div>
    </div>
  )
}

type PanelProps = Pick<WorkspaceProps, 'emit'>

function HashPanel({ emit }: PanelProps) {
  const [text, setText] = useState(HASH_SAMPLE)
  const hash = sha256(text)
  const bits = bitDifference(original, hash)
  function change(value: string) {
    setText(value)
    if (isOneEdit(HASH_SAMPLE, value)) emit('crypto:avalanche')
  }
  return (
    <div className="ws-card">
      <label className="ws-label" htmlFor="hash-input">Message</label>
      <input id="hash-input" type="text" value={text} maxLength={120} autoComplete="off" spellCheck={false} onChange={event => change(event.target.value)} />
      <p className="hash-digits" aria-label={`SHA-256: ${hash}`}>{[...hash].map((digit, index) => <span key={index} aria-hidden="true" className={digit === original[index] ? '' : 'changed'}>{digit}</span>)}</p>
      <div className="bit-meter"><div className="progress"><i style={{ width: `${bits / 2.56}%` }} /></div><b>{bits} of 256 bits changed</b></div>
      <p className="ws-muted">{bits ? 'About half of all bits flip, even for the smallest change. That is how a hash reveals tampering.' : 'Change one single character and watch the hash.'}</p>
    </div>
  )
}

function CipherPanel({ emit }: PanelProps) {
  const [key, setKey] = useState(0)
  const solved = key === CAESAR_KEY
  function turn(value: number) {
    setKey(value)
    if (value === CAESAR_KEY) emit('crypto:caesar')
  }
  return (
    <div className="ws-card">
      <span className="ws-label">Intercepted message</span>
      <p className="cipher-text">{cipherText}</p>
      <label className="ws-label" htmlFor="cipher-key">Shift back by {key}</label>
      <input id="cipher-key" type="range" min="0" max="25" value={key} onChange={event => turn(Number(event.target.value))} />
      <p className={`cipher-text plain ${solved ? 'solved' : ''}`} role="status">{shift(cipherText, -key)}</p>
      <p className="ws-muted">{solved ? 'Only 25 keys to try. AES-256 has more keys than there are atoms on Earth, so trying them all is hopeless.' : 'Turn the key until the message makes sense.'}</p>
    </div>
  )
}

function SaltPanel({ emit }: PanelProps) {
  const [picked, setPicked] = useState<string[]>([])
  const [salted, setSalted] = useState(false)
  const pair = picked.length === 2 && leakedUsers.filter(user => picked.includes(user.name)).every(user => user.password === 'qwerty123')
  function pick(name: string) { setPicked(current => current.includes(name) ? current.filter(item => item !== name) : [...current.slice(-1), name]) }
  function addSalt() { setSalted(true); emit('crypto:salt') }
  return (
    <div className="ws-card">
      <p className="ws-muted">{salted ? 'Same passwords, but every stored value is now different.' : 'A leaked table of password hashes. Select the two people who use the same password.'}</p>
      <table className="ws-table">
        <thead><tr><th>User</th>{salted && <th>Salt</th>}<th>Stored value</th></tr></thead>
        <tbody>{leakedUsers.map(user => (
          <tr key={user.name} className={picked.includes(user.name) ? 'selected' : ''}>
            <td><button type="button" className="link-button" aria-pressed={picked.includes(user.name)} disabled={salted} onClick={() => pick(user.name)}>{user.name}</button></td>
            {salted && <td><code>{user.salt}</code></td>}
            <td><code key={String(salted)} className={salted ? 'hash-fresh' : ''}>{sha256(salted ? user.salt + user.password : user.password).slice(0, 32)}…</code></td>
          </tr>
        ))}</tbody>
      </table>
      {picked.length === 2 && !pair && <p className="ws-feedback warn" role="status">Their hashes are different, so their passwords are too. Compare the first characters.</p>}
      {pair && !salted && <p className="ws-feedback ok" role="status">Right. Same password, same hash. Crack one and you have both.</p>}
      <div className="ws-actions"><button type="button" className="button compact primary" disabled={!pair || salted} onClick={addSalt}>{salted ? 'Salt added' : 'Add a random salt to each user'}</button></div>
      {salted && <p className="ws-muted">Real systems also use a slow function such as Argon2, scrypt or bcrypt, because plain SHA-256 can be guessed billions of times per second.</p>}
    </div>
  )
}
