/** Plain SHA-256. The browser's own crypto.subtle is missing on http:// pages opened from another device. */
const primes: number[] = []
for (let n = 2; primes.length < 64; n += 1) if (primes.every(prime => n % prime)) primes.push(n)
const fraction = (value: number) => ((value - Math.floor(value)) * 0x100000000) >>> 0
const K = primes.map(prime => fraction(Math.cbrt(prime)))
const START = primes.slice(0, 8).map(prime => fraction(Math.sqrt(prime)))
const rotate = (value: number, by: number) => (value >>> by) | (value << (32 - by))

export function sha256(text: string) {
  const input = new TextEncoder().encode(text)
  const padded = new Uint8Array(((input.length + 8) >> 6) * 64 + 64)
  padded.set(input)
  padded[input.length] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(padded.length - 4, input.length * 8)
  const hash = [...START]
  const w = new Uint32Array(64)
  for (let block = 0; block < padded.length; block += 64) {
    for (let i = 0; i < 64; i += 1) {
      if (i < 16) { w[i] = view.getUint32(block + i * 4); continue }
      const s0 = rotate(w[i - 15], 7) ^ rotate(w[i - 15], 18) ^ (w[i - 15] >>> 3)
      const s1 = rotate(w[i - 2], 17) ^ rotate(w[i - 2], 19) ^ (w[i - 2] >>> 10)
      w[i] = w[i - 16] + s0 + w[i - 7] + s1
    }
    let [a, b, c, d, e, f, g, h] = hash
    for (let i = 0; i < 64; i += 1) {
      const t1 = (h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0
      const t2 = ((rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0
    }
    ;[a, b, c, d, e, f, g, h].forEach((value, i) => { hash[i] = (hash[i] + value) >>> 0 })
  }
  return hash.map(value => value.toString(16).padStart(8, '0')).join('')
}

/** How many of the 256 output bits differ. */
export function bitDifference(a: string, b: string) {
  let bits = 0
  for (let i = 0; i < a.length; i += 1) for (let value = parseInt(a[i], 16) ^ parseInt(b[i], 16); value; value >>= 1) bits += value & 1
  return bits
}
