/** `fields` maps a form field to its message; `message` is always safe to show. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly fields: Record<string, string> = {}) { super(message) }
}

/** The server answers, but does not have this feature. A missing record is also a 404, with a message of its own. */
export const NOT_SUPPORTED = 'This server does not support that yet.'
const OFFLINE = 'The account server is not responding. Try again in a moment, or continue as a guest.'

interface Options { method?: string; body?: unknown; token?: string; signal?: AbortSignal }
interface Envelope<T> { success?: boolean; message?: string; data?: T; errors?: Array<{ field: string; message: string }> }

/** Every call to the API goes through here, so errors look the same everywhere. */
export async function api<T>(path: string, { method = 'GET', body, token, signal }: Options = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method, signal,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch { throw new ApiError(OFFLINE, 0) }
  const result = await response.json().catch(() => null) as Envelope<T> | null
  if (response.status === 404) throw new ApiError(!result?.message || result.message.startsWith('Route not found') ? NOT_SUPPORTED : result.message, 404)
  // A stopped API reaches us as an empty 5xx from the dev proxy.
  if (!result) throw new ApiError(OFFLINE, 0)
  if (!response.ok || !result.success) {
    throw new ApiError(result.message ?? 'Something went wrong. Please try again.', response.status, Object.fromEntries((result.errors ?? []).map(item => [item.field, item.message])))
  }
  // Some answers, such as those after deleting something, carry no data.
  return result.data as T
}
