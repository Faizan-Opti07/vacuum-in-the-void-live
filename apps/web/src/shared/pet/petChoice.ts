import { useSyncExternalStore } from 'react'

/** The pets that follow the pointer. Only one is on the page at a time. */
export const pets = [
  { id: 'dragon', name: 'Hun-Tiandi', kind: 'dragon' },
  { id: 'kitten', name: 'Mano', kind: 'kitten' },
] as const
export type Pet = typeof pets[number]['id'] | 'off'

const KEY = 'vitv-pet'
const listeners = new Set<() => void>()
let chosen = read()

function read(): Pet {
  try {
    const saved = window.localStorage.getItem(KEY)
    return saved === 'kitten' || saved === 'off' ? saved : 'dragon'
  } catch { return 'dragon' /* Storage unavailable: use the default. */ }
}
export function choosePet(pet: Pet) {
  chosen = pet
  try { window.localStorage.setItem(KEY, pet) } catch { /* The choice lasts until reload. */ }
  listeners.forEach(listener => listener())
}
export const usePetChoice = () => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener) } }, () => chosen)

/** They follow a mouse. On touch screens there is none, and with reduced motion they stay away. */
const petQuery = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
export const usePetPossible = () => useSyncExternalStore(listener => { petQuery.addEventListener('change', listener); return () => petQuery.removeEventListener('change', listener) }, () => petQuery.matches)

/** The pet that is on the page now. */
export function usePet(): Pet {
  const pet = usePetChoice()
  return usePetPossible() ? pet : 'off'
}
