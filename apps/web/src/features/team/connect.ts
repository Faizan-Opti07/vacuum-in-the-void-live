import { TeamError, type Wire } from './session'

/** Opens the connection to team rooms and live sessions. The library is only loaded when somebody uses them. */
export async function dial(token: string): Promise<Wire> {
  const { io } = await import('socket.io-client')
  // The token is sent in the first message and never in the address.
  const socket = io({ path: '/api/live', transports: ['websocket'], auth: { token }, reconnectionDelayMax: 8000, forceNew: true })
  return new Promise((done, fail) => {
    socket.once('connect', () => { socket.off('connect_error'); done(socket as unknown as Wire) })
    socket.once('connect_error', error => {
      socket.disconnect()
      fail(error.message === 'auth' ? new TeamError('auth', 'Your session has ended. Sign in again.')
        : error.message === 'too-many' ? new TeamError('many', 'You have too many live tabs open. Close one and try again.')
          : new TeamError('offline', 'Live rooms are not available right now. They need the main backend of this website.'))
    })
  })
}

const KEY = 'vitv-team'
/** The room this tab is in, so that reloading the page brings the learner back. */
export interface SavedRoom { room: string; lab: string; user: string }
export function savedRoom(): SavedRoom | null {
  try { const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<SavedRoom> | null; return saved?.room && saved.lab && saved.user ? saved as SavedRoom : null } catch { return null }
}
export function saveRoom(saved: SavedRoom | null) {
  try { if (saved) sessionStorage.setItem(KEY, JSON.stringify(saved)); else sessionStorage.removeItem(KEY) } catch { /* Without storage a reload leaves the room. */ }
}

/** The code is after the # so that it never reaches a server log or another website. */
export const inviteLink = (code: string) => `${location.origin}/team#${code}`
