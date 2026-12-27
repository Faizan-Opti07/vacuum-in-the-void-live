import { safetyCode } from './safetyCode'

/*
 * One voice or video call between two browsers (WebRTC). Sound and picture go directly from one to the other and are
 * always encrypted; the server only passes on the messages that set the call up. Nothing is recorded.
 */

export type CallPhase = 'idle' | 'calling' | 'ringing' | 'connecting' | 'active'
export interface CallState {
  phase: CallPhase
  mic: boolean
  camera: boolean
  remoteMic: boolean
  remoteCamera: boolean
  /** When the two browsers were connected, for the clock. */
  since: number
  code: string
  /** True when a relay hides both addresses. */
  relayed: boolean
  /** Safe to show. */
  problem: string
}
type Signal =
  | { type: 'ring' | 'accept' | 'decline' | 'hangup'; call: string }
  | { type: 'offer' | 'answer'; call: string; sdp: string }
  | { type: 'candidate'; call: string; candidate: RTCIceCandidateInit }
  | { type: 'media'; call: string; mic: boolean; camera: boolean }

interface Line {
  me: string
  signal: (data: unknown) => Promise<unknown>
  ice: () => Promise<{ iceServers: RTCIceServer[]; relayOnly: boolean }>
  onSignal: (listener: (data: unknown) => void) => () => void
}

const quiet: CallState = { phase: 'idle', mic: true, camera: false, remoteMic: true, remoteCamera: false, since: 0, code: '', relayed: false, problem: '' }
const RING_MS = 40000
const CONNECT_MS = 25000

export function mediaProblem(error: unknown, what: 'microphone' | 'camera') {
  const name = error instanceof Error ? error.name : ''
  if (!navigator.mediaDevices) return 'Calls only work on a secure address (https) or on localhost.'
  if (name === 'NotAllowedError') return `Your browser blocks the ${what}. Allow it for this site and try again.`
  if (name === 'NotFoundError') return `No ${what} was found on this device.`
  return `The ${what} could not be started. Another program may be using it.`
}

export class Call {
  state: CallState = quiet
  /**
   * What the teammate sends. Sound and picture are played apart: a player that has both
   * waits for the first picture, so with the camera off there would be no sound at all.
   */
  remoteSound: MediaStream | null = null
  remotePicture: MediaStream | null = null
  localCamera: MediaStream | null = null
  #id = ''
  #caller = false
  #peer: RTCPeerConnection | null = null
  #mic: MediaStreamTrack | null = null
  #early: RTCIceCandidateInit[] = []
  #timer = 0
  #retried = false
  #queue: Promise<unknown> = Promise.resolve()
  #listeners = new Set<() => void>()
  #stop: () => void

  constructor(readonly line: Line) {
    this.#stop = line.onSignal(data => { this.#queue = this.#queue.then(() => this.#receive(data as Signal)).catch(() => this.#end('The call could not be connected.', true)) })
  }

  subscribe = (listener: () => void) => { this.#listeners.add(listener); return () => { this.#listeners.delete(listener) } }
  snapshot = () => this.state
  /** Asks again after waiting, because the call can move on in the meantime. */
  #is(phase: CallPhase) { return this.state.phase === phase }
  #set(change: Partial<CallState>) { this.state = { ...this.state, ...change }; this.#listeners.forEach(listener => listener()) }
  #send(data: Record<string, unknown>) { return this.line.signal({ ...data, call: this.#id }) }
  #wait(ms: number, then: () => void) { window.clearTimeout(this.#timer); this.#timer = window.setTimeout(then, ms) }

  async #openMic(): Promise<boolean> {
    const id = this.#id
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const [track] = stream.getAudioTracks()
      if (id !== this.#id) { track.stop(); return false } // hung up while the browser was asking
      this.#mic = track
      return true
    } catch (error) {
      if (id === this.#id) this.#set({ problem: mediaProblem(error, 'microphone') })
      return false
    }
  }

  async start() {
    if (this.state.phase !== 'idle') return
    this.#id = crypto.randomUUID()
    this.#caller = true
    this.#set({ ...quiet, phase: 'calling' })
    if (!await this.#openMic()) { if (this.#is('calling')) this.#end(this.state.problem); return }
    try { await this.#send({ type: 'ring' }) } catch (error) { return this.#end((error as Error).message) }
    if (this.#is('calling')) this.#wait(RING_MS, () => this.#end('No answer.', true))
  }

  async answer() {
    if (this.state.phase !== 'ringing') return
    this.#set({ phase: 'connecting', problem: '' })
    if (!this.#mic && !await this.#openMic()) {
      if (this.#is('connecting')) { const { problem } = this.state; void this.#send({ type: 'decline' }).catch(() => undefined); this.#end(problem) }
      return
    }
    try {
      await this.#connect()
      await this.#send({ type: 'accept' })
    } catch { this.#end('The call could not be connected.', true) }
  }

  hangUp() {
    if (this.state.phase === 'idle') return
    if (this.state.phase === 'ringing') void this.#send({ type: 'decline' }).catch(() => undefined)
    this.#end('', this.state.phase !== 'ringing')
  }
  /** The teammate left the room. */
  lost() { if (this.state.phase !== 'idle') this.#end('Your teammate left the call.') }
  close() { this.hangUp(); this.#stop() }

  setMic(on: boolean) {
    if (!this.#mic) return
    this.#mic.enabled = on
    this.#set({ mic: on })
    this.#tellMedia()
  }
  async setCamera(on: boolean) {
    const id = this.#id
    if (on) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } } })
        if (id !== this.#id || !this.#peer) { stream.getTracks().forEach(track => track.stop()); return }
        this.localCamera?.getTracks().forEach(track => track.stop())
        this.localCamera = stream
      } catch (error) { if (id === this.#id) this.#set({ problem: mediaProblem(error, 'camera') }); return }
    } else {
      this.localCamera?.getTracks().forEach(track => track.stop()) // turns the camera light off as well
      this.localCamera = null
    }
    await this.#sender('video')?.replaceTrack(this.localCamera?.getVideoTracks()[0] ?? null)
    this.#set({ camera: on, problem: '' })
    this.#tellMedia()
  }
  #tellMedia() { void this.#send({ type: 'media', mic: this.state.mic, camera: this.state.camera }).catch(() => undefined) }
  #sender(kind: 'audio' | 'video') { return this.#peer?.getTransceivers().find(item => item.receiver.track.kind === kind)?.sender }

  async #connect() {
    const id = this.#id
    const { iceServers, relayOnly } = await this.line.ice()
    if (id !== this.#id) return
    const peer = new RTCPeerConnection({ iceServers, iceTransportPolicy: relayOnly ? 'relay' : 'all', bundlePolicy: 'max-bundle' })
    this.#peer = peer
    this.remoteSound = new MediaStream()
    this.remotePicture = new MediaStream()
    this.#set({ phase: 'connecting', relayed: relayOnly })
    peer.ontrack = ({ track }) => { (track.kind === 'audio' ? this.remoteSound : this.remotePicture)?.addTrack(track); this.#set({}) }
    peer.onicecandidate = ({ candidate }) => { if (candidate?.candidate) void this.#send({ type: 'candidate', candidate: candidate.toJSON() }).catch(() => undefined) }
    peer.onconnectionstatechange = () => { if (peer === this.#peer) void this.#moved(peer) }
    this.#wait(CONNECT_MS, () => this.#end(relayOnly || iceServers.length ? 'The two of you could not be connected.' : 'The two of you could not be connected. Calls between different networks need a relay server.', true))
  }

  async #moved(peer: RTCPeerConnection) {
    if (peer.connectionState === 'connected') {
      window.clearTimeout(this.#timer)
      this.#retried = false
      try {
        const code = await safetyCode(peer.localDescription!.sdp, peer.remoteDescription!.sdp)
        if (peer === this.#peer) this.#set({ phase: 'active', code, since: this.state.since || Date.now() })
      } catch { this.#end('The call was stopped, because its encryption could not be checked.', true) }
      if (peer === this.#peer) this.#tellMedia()
    } else if (peer.connectionState === 'failed') {
      if (this.#retried) return this.#end('The connection of the call was lost.', true)
      this.#retried = true
      this.#wait(CONNECT_MS, () => this.#end('The connection of the call was lost.', true))
      if (this.#caller) await this.#offer(peer, true)
    }
  }
  async #offer(peer: RTCPeerConnection, again = false) {
    const offer = await peer.createOffer({ iceRestart: again })
    await peer.setLocalDescription(offer)
    await this.#send({ type: 'offer', sdp: offer.sdp! })
  }

  async #receive(data: Signal) {
    if (data.type === 'ring') {
      if (this.state.phase === 'calling' && this.#caller) {
        // Both called at the same moment. One of the two calls wins, by its name, and is answered at once.
        if (data.call > this.#id) return
        this.#id = data.call
        this.#caller = false
        window.clearTimeout(this.#timer)
        this.#set({ phase: 'ringing' })
        if (this.#mic) await this.answer()
        return
      }
      if (this.state.phase !== 'idle') return void this.line.signal({ type: 'decline', call: data.call }).catch(() => undefined)
      this.#id = data.call
      this.#caller = false
      this.#set({ ...quiet, phase: 'ringing' })
      this.#wait(RING_MS + 5000, () => this.#end('You missed a call.'))
      return
    }
    if (data.call !== this.#id || this.state.phase === 'idle') return // from a call that is over
    const peer = this.#peer
    switch (data.type) {
      case 'decline': return this.#end('Your teammate cannot talk right now.')
      case 'hangup': return this.#end(this.state.phase === 'ringing' ? 'You missed a call.' : 'The call has ended.')
      case 'accept': {
        if (!this.#caller || peer) return
        await this.#connect()
        const made = this.#peer
        if (!made) return
        made.addTransceiver(this.#mic!, { direction: 'sendrecv' })
        made.addTransceiver('video', { direction: 'sendrecv' }) // stays empty until a camera is turned on
        return this.#offer(made)
      }
      case 'offer': {
        if (this.#caller || !peer) return
        await peer.setRemoteDescription({ type: 'offer', sdp: data.sdp })
        for (const item of peer.getTransceivers()) item.direction = 'sendrecv'
        await this.#sender('audio')?.replaceTrack(this.#mic)
        const answer = await peer.createAnswer()
        await peer.setLocalDescription(answer)
        await this.#send({ type: 'answer', sdp: answer.sdp! })
        return this.#addEarly(peer)
      }
      case 'answer':
        if (!this.#caller || !peer || peer.signalingState !== 'have-local-offer') return
        await peer.setRemoteDescription({ type: 'answer', sdp: data.sdp })
        return this.#addEarly(peer)
      case 'candidate':
        if (!peer?.remoteDescription) { this.#early.push(data.candidate); return }
        await peer.addIceCandidate(data.candidate).catch(() => undefined) // one bad address must not end the call
        return
      case 'media': return this.#set({ remoteMic: data.mic, remoteCamera: data.camera })
    }
  }
  async #addEarly(peer: RTCPeerConnection) { for (const candidate of this.#early.splice(0)) await peer.addIceCandidate(candidate).catch(() => undefined) }

  #end(problem = '', tell = false) {
    if (tell && this.#id) void this.#send({ type: 'hangup' }).catch(() => undefined)
    window.clearTimeout(this.#timer)
    this.#peer?.close()
    this.#mic?.stop()
    this.localCamera?.getTracks().forEach(track => track.stop())
    this.#peer = null; this.#mic = null; this.localCamera = null; this.remoteSound = null; this.remotePicture = null
    this.#early = []; this.#retried = false; this.#id = ''
    this.#set({ ...quiet, problem })
  }
}
