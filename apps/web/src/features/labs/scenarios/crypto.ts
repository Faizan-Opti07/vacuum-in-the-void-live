export const HASH_SAMPLE = 'Pay Sara 100 euro'
export const CAESAR_KEY = 7
export const CAESAR_PLAIN = 'THE BACKUP KEY IS UNDER THE OLD SERVER'

export function shift(text: string, by: number) {
  return text.replace(/[A-Z]/g, letter => String.fromCharCode((letter.charCodeAt(0) - 65 + by + 26) % 26 + 65))
}

/** True when `b` is `a` with exactly one character added, removed or replaced. */
export function isOneEdit(a: string, b: string) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false
  let start = 0
  while (start < a.length && a[start] === b[start]) start += 1
  let end = 0
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1
  return a.length - start - end <= 1 && b.length - start - end <= 1
}

/** Invented accounts. Two of them made the same bad choice. */
export const leakedUsers = [
  { name: 'amir', password: 'sunflower9', salt: '9f3c' },
  { name: 'bea', password: 'qwerty123', salt: '41ad' },
  { name: 'chen', password: 'M8!river-lamp', salt: 'c07e' },
  { name: 'dana', password: 'qwerty123', salt: '6b52' },
]
