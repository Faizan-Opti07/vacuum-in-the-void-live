import { useEffect, useState } from 'react'
import { api } from '@/shared/api'

type Answer = 'free' | 'taken'

/** Asks the server whether a username is free, a moment after typing stops. The Bloom filter there answers most new names without the database. */
export function useNameCheck(name: string, valid: boolean): Answer | null {
  const [known, setKnown] = useState<{ name: string; answer: Answer } | null>(null)
  useEffect(() => {
    if (!valid) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      api<{ username?: { available: boolean } }>(`/auth/check-availability?username=${encodeURIComponent(name)}`, { signal: controller.signal })
        .then(data => { if (data.username && !controller.signal.aborted) setKnown({ name, answer: data.username.available ? 'free' : 'taken' }) })
        .catch(() => { /* Only a help while typing. The server checks again when the form is sent. */ })
    }, 450)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [name, valid])
  return valid && known?.name === name ? known.answer : null
}
