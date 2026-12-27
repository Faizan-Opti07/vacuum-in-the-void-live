import { Mic, MicOff, Phone, PhoneCall, PhoneOff, ShieldCheck, Video, VideoOff } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { usePlayer } from '@/shared/usePlayer'
import { Call } from './call'
import type { TeamSession } from './session'

function Picture({ stream, own, label }: { stream: MediaStream | null; own?: boolean; label: string }) {
  return <video ref={usePlayer<HTMLVideoElement>(stream)} autoPlay playsInline muted aria-label={label} className={own ? 'team-own-picture' : undefined} />
}
const Sound = ({ stream }: { stream: MediaStream | null }) => <audio ref={usePlayer<HTMLAudioElement>(stream)} autoPlay />

function Clock({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer) }, [])
  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  return <time>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</time>
}

export function TeamCall({ session, mate, online }: { session: TeamSession; mate: { id: string; name: string } | null; online: boolean }) {
  const [call, setCall] = useState<Call | null>(null)
  useEffect(() => {
    const line = new Call(session)
    setCall(line)
    return () => line.close()
  }, [session])
  const mateId = mate?.id
  useEffect(() => { if (call && !mateId) call.lost() }, [call, mateId])
  return call && <CallView call={call} name={mate?.name ?? 'your teammate'} canCall={mate !== null && online} />
}

function CallView({ call, name, canCall }: { call: Call; name: string; canCall: boolean }) {
  const state = useSyncExternalStore(call.subscribe, call.snapshot)
  const { phase } = state
  const talking = phase === 'connecting' || phase === 'active'
  return (
    <div className="team-call">
      {phase === 'idle' && canCall && <button type="button" className="button secondary full" onClick={() => void call.start()}><Phone size={15} />Call {name}</button>}
      {phase === 'calling' && <div className="team-call-bar" role="status"><PhoneCall size={16} /><span>Calling {name}…</span><button type="button" className="team-hang-up" aria-label="Stop calling" onClick={() => call.hangUp()}><PhoneOff size={15} /></button></div>}
      {phase === 'ringing' && (
        <div className="team-ringing" role="alertdialog" aria-label={`${name} is calling`}>
          <PhoneCall size={20} />
          <p><b>{name} is calling</b><small>Your camera stays off until you turn it on.</small></p>
          <div><button type="button" className="button primary" onClick={() => void call.answer()}><Phone size={15} />Answer</button><button type="button" className="button danger-soft" onClick={() => call.hangUp()}><PhoneOff size={15} />Decline</button></div>
        </div>
      )}
      {talking && <>
        <div className={`team-pictures ${state.remoteCamera || state.camera ? 'open' : ''}`}>
          <Sound stream={call.remoteSound} />
          {state.remoteCamera && <Picture stream={call.remotePicture} label={`Camera of ${name}`} />}
          {state.camera && <Picture stream={call.localCamera} own label="Your camera" />}
          {state.camera && !state.remoteCamera && <span>{name} has the camera off</span>}
        </div>
        <div className="team-call-bar">
          <span role="status">{phase === 'active' ? <><Clock since={state.since} />{!state.remoteMic && <small>{name} is muted</small>}</> : 'Connecting…'}</span>
          <button type="button" aria-pressed={!state.mic} aria-label={state.mic ? 'Mute your microphone' : 'Turn your microphone on'} title={state.mic ? 'Mute' : 'Unmute'} onClick={() => call.setMic(!state.mic)}>{state.mic ? <Mic size={15} /> : <MicOff size={15} />}</button>
          <button type="button" aria-pressed={state.camera} disabled={phase !== 'active'} aria-label={state.camera ? 'Turn your camera off' : 'Turn your camera on'} title={state.camera ? 'Camera off' : 'Camera on'} onClick={() => void call.setCamera(!state.camera)}>{state.camera ? <Video size={15} /> : <VideoOff size={15} />}</button>
          <button type="button" className="team-hang-up" aria-label="Hang up" title="Hang up" onClick={() => call.hangUp()}><PhoneOff size={15} /></button>
        </div>
        {phase === 'active' && (
          <details className="team-safety">
            <summary><ShieldCheck size={14} />Encrypted · compare your code</summary>
            <code>{state.code.replace(/^(.{17}) /, '$1\n')}</code>
            <p>Read it to each other. If {name} sees the same numbers, nobody is listening in between.</p>
            <p>{state.relayed ? 'A relay server hides your internet address from each other.' : 'This is a direct call, so your two devices can see each other’s internet address.'}</p>
          </details>
        )}
      </>}
      {state.problem && <p className="team-problem" role="alert">{state.problem}</p>}
    </div>
  )
}
