import { useEffect, useRef } from 'react'

/**
 * Connects a live stream to an <audio> or <video>. React has no attribute for it.
 * Browsers never start a player that got an empty stream, also not when a track arrives later.
 * So this waits for the first track, and connects again when the tracks change.
 */
export function usePlayer<E extends HTMLMediaElement>(stream: MediaStream | null) {
  const ref = useRef<E>(null)
  const tracks = stream?.getTracks().map(track => track.id).join() ?? ''
  useEffect(() => {
    const player = ref.current
    if (!player) return
    player.srcObject = null
    if (!stream || !tracks) return
    player.srcObject = stream
    void player.play().catch(() => undefined) // Replaced by a newer stream, or the page may not play sound yet.
  }, [stream, tracks])
  return ref
}
