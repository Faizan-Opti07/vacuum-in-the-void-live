import { mediaProblem } from '@/features/team/call'
import { ask, TeamError, type Wire } from '@/features/team/session'

/*
 * One browser's side of a live session. The expert's browser has one direct, encrypted connection with every learner
 * and sends them its microphone and one picture (camera or screen). A learner only sends a voice, and only after the
 * expert gave the word and the learner turned the microphone on. The expert's browser passes that voice on to the
 * others. The server only passes on the messages that set this up. Nothing is recorded.
 */

export interface Person { id: string; visit: string; name: string; xp: number | null; hand: number | null; speaks: boolean }
export interface Question { id: string; by: string; name: string; text: string; at: number; answered: boolean; votes: number; voted: boolean }
export interface HostMedia { mic: boolean; camera: boolean; screen: boolean }
export interface StageView {
  session: string; title: string; started: number; ends: number; now: number
  host: { id: string; name: string; online: boolean; media: HostMedia }
  people: Person[]
  questions: Question[]
}
export type Reason = 'ended' | 'time' | 'removed' | 'other-tab' | 'left' | 'signed-out'
export interface StageState {
  status: 'waiting' | 'on' | 'offline' | 'closed'
  reason: Reason | ''
  view: StageView | null
  /** Only for the expert. */
  media: HostMedia
  /** Whether this learner's microphone is on. */
  speaking: boolean
  /** The learner's connection to the expert. */
  line: 'connecting' | 'connected' | 'failed'
  /** Safe to show. */
  problem: string
}
type Entered = { role: 'waiting' } | { role: 'expert' | 'learner'; view: StageView }
type Signal = { link: string } & ({ type: 'offer'; sdp: string } | { type: 'answer'; sdp: string } | { type: 'candidate'; candidate: RTCIceCandidateInit })
interface Ice { iceServers: RTCIceServer[]; relayOnly: boolean }
interface Peer { link: string; to: string; visit: string; pc: RTCPeerConnection; early: RTCIceCandidateInit[]; video: RTCRtpSender | null; voice: MediaStreamTrack | null; others: MediaStreamAudioDestinationNode | null; timer: number }

const ICE_MS = 20 * 60 * 1000
const CONNECT_MS = 20000
const MOST_TRIES = 3
/** All pictures together use at most this much of the expert's upload. */
const UPLOAD = 4_000_000
export const pictureRate = (learners: number) => Math.round(Math.min(900_000, Math.max(150_000, UPLOAD / Math.max(1, learners))))

export async function openMic(): Promise<MediaStreamTrack> {
  try { return (await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })).getAudioTracks()[0] } catch (error) { throw new TeamError('mic', mediaProblem(error, 'microphone')) }
}

export class Stage {
  state: StageState = { status: 'waiting', reason: '', view: null, media: { mic: true, camera: false, screen: false }, speaking: false, line: 'connecting', problem: '' }
  /** What the expert's own camera or screen shows. */
  picture: MediaStream | null = null
  /** For a learner: the expert's picture and sound, and the other learners who speak. Sound is apart, because a player with a picture stays silent until the first picture arrives. */
  readonly main = new MediaStream()
  readonly speech = new MediaStream()
  readonly voices = new MediaStream()
  /** For the expert: the voice of every learner, by person. */
  readonly heard = new Map<string, MediaStream>()

  #expert = false
  #over = false
  #peers = new Map<string, Peer>() // by person
  #tries = new Map<string, number>() // by visit
  #early = new Map<string, RTCIceCandidateInit[]>() // addresses that came before their offer
  #queue: Promise<unknown> = Promise.resolve()
  #ice: { at: number; answer: Promise<Ice> } | null = null
  #mixer: AudioContext | null = null
  #sources = new Map<string, MediaStreamAudioSourceNode>()
  #talk: MediaStreamTrack | null = null
  #listeners = new Set<() => void>()

  /** `mic` is the open microphone of the expert, and null for a learner. */
  constructor(readonly wire: Wire, readonly session: string, readonly me: string, readonly mic: MediaStreamTrack | null) {
    wire.on('stage', (view: StageView) => this.#show(view))
    wire.on('stage:open', () => void this.#again())
    wire.on('stage:closed', ({ reason }: { reason: Reason }) => this.#finish(reason))
    wire.on('stage:signal', ({ from, data }: { from: string; data: Signal }) => { this.#queue = this.#queue.then(() => this.#receive(from, data)).catch(() => undefined) })
    wire.on('connect', () => void this.#again())
    wire.on('disconnect', () => { if (this.#over) return; if (wire.active) this.#set({ status: 'offline' }); else this.#finish('signed-out') })
  }

  subscribe = (listener: () => void) => { this.#listeners.add(listener); return () => { this.#listeners.delete(listener) } }
  snapshot = () => this.state
  #set(change: Partial<StageState>) { this.state = { ...this.state, ...change }; this.#listeners.forEach(listener => listener()) }
  #fail(error: unknown) { this.#set({ problem: error instanceof TeamError ? error.message : 'Something went wrong. Please try again.' }) }

  async enter() {
    const entered = await ask<Entered>(this.wire, 'stage:enter', { session: this.session })
    if (this.#over) return
    if (entered.role === 'waiting') { this.#set({ status: 'waiting', view: null }); return }
    this.#expert = entered.role === 'expert'
    this.#show(entered.view)
    // After a lost connection the server may have forgotten what is on
    if (this.#expert) this.#tellMedia()
  }
  /** After a lost connection, or when the expert has started. */
  async #again() {
    if (this.#over) return
    try { await this.enter() } catch (error) {
      if (error instanceof TeamError && error.code === 'gone') this.#finish('ended')
      else if (error instanceof TeamError && error.code === 'removed') this.#finish('removed')
      else this.#fail(error)
    }
  }

  /** One small action. Problems are shown and never thrown. */
  async act(event: string, data: Record<string, unknown> = {}) {
    try { await ask(this.wire, event, data); this.#set({ problem: '' }); return true } catch (error) { this.#fail(error); return false }
  }

  #show(view: StageView) {
    if (this.#over) return
    this.#set({ status: 'on', view })
    if (this.#expert) { this.#connectAll(view.people); this.#mix() } else if (this.#talk && !view.people.find(person => person.id === this.me)?.speaks) this.mute()
  }

  // ---- The expert ----
  setMic(on: boolean) {
    if (!this.mic) return
    this.mic.enabled = on
    this.#set({ media: { ...this.state.media, mic: on } })
    this.#tellMedia()
  }
  #tellMedia() { void ask(this.wire, 'stage:media', this.state.media).catch(() => undefined) }

  /** Camera or screen: one picture at a time. */
  async show(what: 'camera' | 'screen' | null) {
    let next: MediaStream | null = null
    try {
      if (what === 'camera') next = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24 } } })
      if (what === 'screen') next = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 10, max: 15 } }, audio: false })
    } catch (error) {
      // Closing the browser's own window for choosing a screen is not a problem
      if (what === 'camera') this.#set({ problem: mediaProblem(error, 'camera') })
      return
    }
    if (this.#over) { next?.getTracks().forEach(track => track.stop()); return }
    this.picture?.getTracks().forEach(track => track.stop())
    this.picture = next
    const track = next?.getVideoTracks()[0] ?? null
    if (track) {
      track.contentHint = what === 'screen' ? 'detail' : 'motion'
      track.onended = () => { if (this.picture === next) void this.show(null) } // "Stop sharing" in the browser's own bar
    }
    this.#set({ media: { ...this.state.media, camera: what === 'camera', screen: what === 'screen' }, problem: '' })
    this.#tellMedia()
    await Promise.all([...this.#peers.values()].map(peer => peer.video?.replaceTrack(track).catch(() => undefined)))
  }

  #connectAll(people: Person[]) {
    for (const [id, peer] of this.#peers) if (!people.some(person => person.id === id && person.visit === peer.visit)) this.#drop(id)
    for (const person of people) if (!this.#peers.has(person.id) && (this.#tries.get(person.visit) ?? 0) < MOST_TRIES) void this.#call(person)
    const maxBitrate = pictureRate(people.length)
    for (const { video } of this.#peers.values()) {
      const settings = video?.getParameters()
      if (!video || !settings?.encodings?.length || settings.encodings[0].maxBitrate === maxBitrate) continue
      settings.encodings[0].maxBitrate = maxBitrate
      void video.setParameters(settings).catch(() => undefined)
    }
  }

  async #call(person: Person) {
    const tries = (this.#tries.get(person.visit) ?? 0) + 1
    this.#tries.set(person.visit, tries)
    const peer = this.#open(person.id, person.visit, `${person.visit}.${tries}.${Math.random().toString(36).slice(2, 8)}`)
    try {
      const { iceServers, relayOnly } = await this.#servers()
      if (this.#peers.get(person.id) !== peer) return
      peer.pc.setConfiguration({ iceServers, iceTransportPolicy: relayOnly ? 'relay' : 'all', bundlePolicy: 'max-bundle' })
      // The order matters: the learner's browser knows the parts by their place
      if (this.mic) peer.pc.addTransceiver(this.mic, { direction: 'sendrecv' })
      this.#mixer ??= new AudioContext()
      void this.#mixer.resume().catch(() => undefined)
      peer.others = this.#mixer.createMediaStreamDestination()
      peer.pc.addTransceiver(peer.others.stream.getAudioTracks()[0], { direction: 'sendonly' })
      const video = peer.pc.addTransceiver('video', { direction: 'sendonly', sendEncodings: [{ maxBitrate: pictureRate(this.state.view?.people.length ?? 1) }] })
      peer.video = video.sender
      await video.sender.replaceTrack(this.picture?.getVideoTracks()[0] ?? null)
      this.#mix()
      await peer.pc.setLocalDescription(await peer.pc.createOffer())
      await this.#send(peer, { type: 'offer', sdp: peer.pc.localDescription!.sdp })
      peer.timer = window.setTimeout(() => { if (peer.pc.connectionState !== 'connected') this.#retry(peer) }, CONNECT_MS)
    } catch { this.#retry(peer) }
  }
  #retry(peer: Peer) {
    if (this.#over || this.#peers.get(peer.to) !== peer) return
    this.#drop(peer.to)
    window.setTimeout(() => { if (!this.#over && this.state.view) this.#connectAll(this.state.view.people) }, 1500)
  }

  /** Every learner hears everybody who has the word, but not their own voice. */
  #mix() {
    if (!this.#mixer) return
    const speaks = new Set(this.state.view?.people.filter(person => person.speaks).map(person => person.id))
    for (const [id, source] of this.#sources) {
      source.disconnect()
      if (speaks.has(id)) for (const peer of this.#peers.values()) if (peer.to !== id && peer.others) source.connect(peer.others)
    }
  }

  // ---- A learner ----
  async speak() {
    const line = [...this.#peers.values()][0]
    if (!line || this.#talk) return
    try {
      const track = await openMic()
      const allowed = this.state.view?.people.find(person => person.id === this.me)?.speaks
      if (this.#over || !allowed || this.#talk) { track.stop(); return } // the word was taken back while the browser was asking
      this.#talk = track
      await this.#attachVoice()
      this.#set({ speaking: true, problem: '' })
    } catch (error) { this.#fail(error) }
  }
  mute() {
    this.#talk?.stop() // turns the microphone light off as well
    this.#talk = null
    void this.#attachVoice()
    this.#set({ speaking: false })
  }
  async #attachVoice() { for (const { pc } of this.#peers.values()) await pc.getTransceivers()[0]?.sender.replaceTrack(this.#talk).catch(() => undefined) }

  // ---- Both ----
  #servers() {
    if (!this.#ice || Date.now() - this.#ice.at > ICE_MS) {
      const asked = { at: Date.now(), answer: ask<Ice>(this.wire, 'stage:ice') }
      asked.answer.catch(() => { if (this.#ice === asked) this.#ice = null })
      this.#ice = asked
    }
    return this.#ice.answer
  }
  #send(peer: Peer, data: Record<string, unknown>) { return ask(this.wire, 'stage:signal', { to: peer.to, data: { ...data, link: peer.link } }) }

  #open(to: string, visit: string, link: string, config?: RTCConfiguration) {
    this.#drop(to)
    const peer: Peer = { link, to, visit, pc: new RTCPeerConnection({ bundlePolicy: 'max-bundle', ...config }), early: [], video: null, voice: null, others: null, timer: 0 }
    this.#peers.set(to, peer)
    const { pc } = peer
    pc.onicecandidate = ({ candidate }) => { if (candidate?.candidate) void this.#send(peer, { type: 'candidate', candidate: candidate.toJSON() }).catch(() => undefined) }
    pc.ontrack = ({ track, transceiver }) => { if (this.#peers.get(to) === peer) this.#gotTrack(peer, track, pc.getTransceivers().indexOf(transceiver)) }
    pc.onconnectionstatechange = () => {
      if (this.#peers.get(to) !== peer) return
      if (pc.connectionState === 'connected') {
        window.clearTimeout(peer.timer)
        if (this.#expert) this.#tries.set(visit, 0); else this.#set({ line: 'connected' })
      } else if (pc.connectionState === 'failed') { if (this.#expert) this.#retry(peer); else this.#set({ line: 'failed' }) }
    }
    return peer
  }
  #gotTrack(peer: Peer, track: MediaStreamTrack, place: number) {
    if (!this.#expert) { (place === 1 ? this.voices : track.kind === 'audio' ? this.speech : this.main).addTrack(track); this.#set({}); return }
    if (track.kind !== 'audio' || peer.voice) return
    peer.voice = track
    const stream = new MediaStream([track])
    this.heard.set(peer.to, stream)
    if (this.#mixer) this.#sources.set(peer.to, this.#mixer.createMediaStreamSource(stream))
    this.#mix()
    this.#set({})
  }
  #drop(id: string) {
    const peer = this.#peers.get(id)
    if (!peer) return
    this.#peers.delete(id)
    window.clearTimeout(peer.timer)
    peer.pc.close()
    this.#sources.get(id)?.disconnect()
    this.#sources.delete(id)
    this.heard.delete(id)
    if (!this.#expert) for (const stream of [this.main, this.speech, this.voices]) stream.getTracks().forEach(track => stream.removeTrack(track))
  }

  async #receive(from: string, data: Signal) {
    if (this.#over) return
    const known = this.#peers.get(from)
    if (data.type === 'offer') {
      if (this.#expert || from !== this.state.view?.host.id) return // only the expert calls
      const { iceServers, relayOnly } = await this.#servers()
      if (this.#over) return
      const peer = this.#open(from, '', data.link, { iceServers, iceTransportPolicy: relayOnly ? 'relay' : 'all' })
      this.#set({ line: 'connecting' })
      peer.early = this.#early.get(data.link) ?? []
      this.#early.clear()
      await peer.pc.setRemoteDescription({ type: 'offer', sdp: data.sdp })
      const [voice] = peer.pc.getTransceivers()
      if (voice) voice.direction = 'sendrecv' // stays silent until this learner turns the microphone on
      await this.#attachVoice()
      await peer.pc.setLocalDescription(await peer.pc.createAnswer())
      await this.#send(peer, { type: 'answer', sdp: peer.pc.localDescription!.sdp })
      return this.#addEarly(peer)
    }
    if (data.type === 'answer') {
      if (!this.#expert || known?.link !== data.link || known.pc.signalingState !== 'have-local-offer') return
      await known.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp })
      return this.#addEarly(known)
    }
    if (known?.link !== data.link) { if (!this.#expert && this.#early.size < 4) this.#early.set(data.link, [...this.#early.get(data.link) ?? [], data.candidate].slice(0, 40)); return }
    if (!known.pc.remoteDescription) { known.early.push(data.candidate); return }
    await known.pc.addIceCandidate(data.candidate).catch(() => undefined) // one bad address must not end the call
  }
  async #addEarly(peer: Peer) { for (const candidate of peer.early.splice(0)) await peer.pc.addIceCandidate(candidate).catch(() => undefined) }

  #finish(reason: Reason) {
    if (this.#over) return
    this.#over = true
    for (const id of [...this.#peers.keys()]) this.#drop(id)
    this.#talk?.stop()
    this.mic?.stop()
    this.picture?.getTracks().forEach(track => track.stop())
    this.picture = null
    void this.#mixer?.close().catch(() => undefined)
    this.wire.disconnect()
    this.#set({ status: 'closed', reason, speaking: false })
  }
  /** This browser leaves. An expert can come back within five minutes. */
  close() { this.#finish('left') }
}
