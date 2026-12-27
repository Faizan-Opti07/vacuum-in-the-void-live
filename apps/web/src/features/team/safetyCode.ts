/** The certificate fingerprints in a call description. The browser refuses a call whose certificate does not match. */
export function fingerprints(sdp: string): string[] {
  return [...new Set([...sdp.matchAll(/^a=fingerprint:(\S+) (\S+)\s*$/gim)].map(match => `${match[1].toLowerCase()} ${match[2].toUpperCase()}`))]
}

/**
 * A number both people can compare. It is made from the encryption certificates of both sides, so somebody who
 * sits in between, even the server, would give the two people different numbers. 30 digits, because a short
 * code could be matched by trying many certificates.
 */
export async function safetyCode(localSdp: string, remoteSdp: string): Promise<string> {
  const [mine, theirs] = [fingerprints(localSdp), fingerprints(remoteSdp)]
  if (mine.length !== 1 || theirs.length !== 1) throw new Error('A call must use exactly one certificate on each side.')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode([mine[0], theirs[0]].sort().join('|')))
  let number = [...new Uint8Array(digest)].reduce((sum, byte) => (sum << 8n) | BigInt(byte), 0n) % 10n ** 30n
  const groups: string[] = []
  for (let i = 0; i < 6; i += 1) { groups.unshift(String(number % 100000n).padStart(5, '0')); number /= 100000n }
  return groups.join(' ')
}
