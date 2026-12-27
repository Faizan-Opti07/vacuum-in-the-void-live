/*
 * One browser's side of a team room. It keeps the shared list of steps, sends the learner's own steps
 * one after another, and catches up after a lost connection. No page code here, so it can be tested alone.
 */

/** One action in the lab. The server numbers them, so both browsers apply them in the same order. */
export interface Step { seq: number; id: string; ch: string; by: string; body: Record<string, unknown> }
export interface Member { id: string; name: string; online: boolean }
export interface ChatMessage { id: string; by: string; name: string; text: string; at: number }
export interface Invite { code: string; expires: number }
export interface RoomView { room: string; lab: string; host: string; run: number; seq: number; closes: number; members: Member[]; chat: ChatMessage[]; steps: Step[]; invite: Invite | null }
/** The room of a match of Red vs Blue has this in place of a lab. */
export const BATTLE_ROOM = 'red-vs-blue'
export type Status = 'connecting' | 'online' | 'offline' | 'closed'
export interface TeamState {
  status: Status
  /** Why the room is closed, or why it could not be opened. */
  reason: string
  host: string
  run: number
  members: Member[]
  chat: ChatMessage[]
  invite: Invite | null
  /** Which task the others are looking at. */
  at: Record<string, { task: number; view: string }>
  /** Safe to show. */
  problem: string
  /** How many matches of Red vs Blue the server has saved in this room. */
  saved: number
}

/** The part of a Socket.IO connection that is used here. */
export interface Wire {
  connected: boolean
  active: boolean
  on(event: string, listener: (data: never) => void): unknown
  timeout(ms: number): { emitWithAck(event: string, data: unknown): Promise<unknown> }
  connect(): unknown
  disconnect(): unknown
}
type Answer<T> = { ok: true; data: T } | { ok: false; code: string; message: string }

export class TeamError extends Error { constructor(readonly code: string, message: string) { super(message) } }
const NO_ANSWER = 'The connection was lost. Trying again…'
const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16)
const pause = (ms: number) => new Promise(done => { setTimeout(done, ms) })

export async function ask<T>(wire: Wire, event: string, data: unknown = {}): Promise<T> {
  let answer: Answer<T>
  try { answer = await wire.timeout(8000).emitWithAck(event, data) as Answer<T> } catch { throw new TeamError('lost', NO_ANSWER) }
  if (!answer.ok) throw new TeamError(answer.code, answer.message)
  return answer.data
}

interface Waiting { id: string; ch: string; key?: string; body: Record<string, unknown> }

export class TeamSession {
  readonly room: string
  readonly lab: string
  /** Every step of this run, in order. */
  steps: Step[]
  /** The learner's own steps that the server has not confirmed yet, oldest first. */
  waiting: Waiting[] = []
  /** Steps up to this number were done before this browser came in. */
  joinedAt: number
  state: TeamState
  #seq: number
  #sending = false
  #listeners = new Set<() => void>()
  #signals = new Set<(data: unknown) => void>()

  constructor(readonly wire: Wire, readonly me: string, view: RoomView) {
    this.room = view.room
    this.lab = view.lab
    this.steps = view.steps
    this.#seq = this.joinedAt = view.seq
    this.state = { status: 'online', reason: '', host: view.host, run: view.run, members: view.members, chat: view.chat, invite: view.invite, at: {}, problem: '', saved: 0 }
    wire.on('step', (step: Step) => this.#take([step]))
    wire.on('members', ({ host, members }: { host: string; members: Member[] }) => this.#set({ host, members, ...(members.length > 1 || host !== me ? { invite: null } : {}) }))
    wire.on('chat', (message: ChatMessage) => { if (!this.state.chat.some(item => item.id === message.id)) this.#set({ chat: [...this.state.chat.slice(-199), message] }) })
    wire.on('at', ({ user, task, view: place }: { user: string; task: number; view: string }) => this.#set({ at: { ...this.state.at, [user]: { task, view: place } } }))
    wire.on('restarted', ({ run }: { run: number }) => this.#startRun(run))
    wire.on('signal', ({ data }: { data: unknown }) => this.#signals.forEach(listener => listener(data)))
    wire.on('battle:saved', () => this.#set({ saved: this.state.saved + 1 }))
    wire.on('closed', ({ reason }: { reason: string }) => this.#close(reason))
    wire.on('disconnect', () => { if (this.state.status !== 'closed') this.#set({ status: 'offline' }); if (!wire.active) this.#close('session') })
    wire.on('connect_error', () => { if (!wire.active) this.#close('session') })
    wire.on('connect', () => { void this.#resume() })
  }

  // For React's useSyncExternalStore
  subscribe = (listener: () => void) => { this.#listeners.add(listener); return () => { this.#listeners.delete(listener) } }
  snapshot = () => this.state
  onSignal(listener: (data: unknown) => void) { this.#signals.add(listener); return () => { this.#signals.delete(listener) } }

  #set(change: Partial<TeamState>) { this.state = { ...this.state, ...change }; this.#listeners.forEach(listener => listener()) }
  #close(reason: string) {
    if (this.state.status === 'closed') return
    this.#set({ status: 'closed', reason })
    this.wire.disconnect()
  }
  #startRun(run: number) {
    if (run === this.state.run) return
    this.steps = []; this.waiting = []; this.#seq = this.joinedAt = 0
    this.#set({ run })
  }
  #take(steps: Step[]) {
    for (const step of steps) {
      if (step.seq <= this.#seq) continue
      this.#seq = step.seq
      this.steps.push(step)
      if (step.by === this.me) this.waiting = this.waiting.filter(item => item.id !== step.id)
    }
    this.#set({})
  }

  async #resume() {
    try {
      const view = await ask<RoomView>(this.wire, 'room:resume', { room: this.room, run: this.state.run, since: this.#seq })
      this.#startRun(view.run)
      this.#set({ status: 'online', host: view.host, members: view.members, chat: view.chat, invite: view.invite, problem: '' })
      this.#take(view.steps)
      void this.#pump()
    } catch (error) {
      if (error instanceof TeamError && error.code !== 'lost' && error.code !== 'slow' && error.code !== 'server') return this.#close(error.code)
      await pause(3000)
      if (this.wire.connected && this.state.status === 'offline') void this.#resume()
    }
  }

  /** Puts an action in the shared list. Actions with the same key replace each other while they wait: only the last place of a dragged device counts. */
  send(ch: string, body: Record<string, unknown>, key?: string) {
    const last = this.waiting.at(-1)
    // The first one may be on its way already
    if (key && last?.key === key && last.ch === ch && this.waiting.length > 1) this.waiting = this.waiting.slice(0, -1)
    this.waiting = [...this.waiting, { id: newId(), ch, key, body }]
    this.#set({})
    void this.#pump()
  }

  async #pump() {
    if (this.#sending) return
    this.#sending = true
    while (this.waiting.length && this.state.status === 'online') {
      const { run } = this.state
      const step = this.waiting[0]
      try {
        await ask(this.wire, 'step', { ...step, run })
        this.#done(step)
      } catch (error) {
        const code = error instanceof TeamError ? error.code : 'lost'
        if (code === 'slow') { await pause(400); continue }
        if (code === 'lost' || code === 'server') { await pause(1000); continue } // the same id again, so it can never count twice
        this.#done(step)
        if (code !== 'old') this.#set({ problem: (error as Error).message })
      }
    }
    this.#sending = false
  }
  #done(step: Waiting) { if (this.waiting.includes(step)) { this.waiting = this.waiting.filter(item => item !== step); this.#set({}) } }

  async #try(work: () => Promise<unknown>) {
    try { await work(); if (this.state.problem) this.#set({ problem: '' }); return true } catch (error) { this.#set({ problem: (error as Error).message }); return false }
  }
  say = (text: string) => this.#try(() => ask(this.wire, 'chat', { text }))
  newInvite = () => this.#try(async () => { this.#set({ invite: await ask<Invite>(this.wire, 'room:invite') }) })
  remove = (user: string) => this.#try(() => ask(this.wire, 'room:remove', { user }))
  restart = () => this.#try(() => ask(this.wire, 'room:restart'))
  report = (user: string, reason: string, block: boolean) => this.#try(() => ask(this.wire, 'report', { user, reason, block }))
  signal = (data: unknown) => ask(this.wire, 'signal', { data })
  ice = () => ask<{ iceServers: RTCIceServer[]; relayOnly: boolean }>(this.wire, 'ice')
  lookAt(task: number, view: string) { if (this.state.status === 'online') void ask(this.wire, 'at', { task, view }).catch(() => undefined) }
  async leave() {
    await ask(this.wire, 'room:leave').catch(() => undefined)
    this.#close('left')
  }
  /** Closes the page's connection but stays a member, so the learner can come back. */
  drop() {
    this.state = { ...this.state, status: 'closed', reason: 'gone' }
    setTimeout(() => this.wire.disconnect(), 50) // a running call still has to say goodbye
  }
}
