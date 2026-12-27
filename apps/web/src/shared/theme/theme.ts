import { useSyncExternalStore } from 'react'

export type SceneId = 'solar-flare' | 'black-hole' | 'ice' | 'aurora' | 'sakura' | 'nebula' | 'clearing' | 'daylight'
export type SwitchEffect = 'flare' | 'suck-in' | 'freeze' | 'reveal' | 'bloom'

export interface Theme {
  id: string
  name: string
  accent: string
  accent2: string
  /** Animated page background. */
  scene?: SceneId
  /** Played when switching to this theme. */
  effect?: SwitchEffect
  /** Brighter colours for the login black hole, when the accent is too dark for space. */
  hole?: [string, string]
}

/** Every colour theme. The full colour sets live in styles/themes.css under the same id. */
export const themes: Theme[] = [
  { id: 'void', name: 'Clearing in the Sky', accent: '#b8f455', accent2: '#9578ff', scene: 'clearing' },
  // Landscapes and light themes, from frontend/themes_flares
  { id: 'solar-flare', name: 'Solar Flare', accent: '#ff8a3d', accent2: '#ffc247', scene: 'solar-flare', effect: 'flare' },
  { id: 'black-hole', name: 'Black Hole', accent: '#ff9e3d', accent2: '#8b5cf6', scene: 'black-hole', effect: 'suck-in' },
  { id: 'ice', name: 'Ice', accent: '#7dd3fc', accent2: '#a5b4fc', scene: 'ice', effect: 'freeze' },
  { id: 'aurora', name: 'Aurora', accent: '#34f5c5', accent2: '#f472b6', scene: 'aurora', effect: 'reveal' },
  { id: 'sakura', name: 'Sakura', accent: '#ff9ec4', accent2: '#ffd9a8', scene: 'sakura', effect: 'bloom' },
  { id: 'light', name: 'Light', accent: '#4f46e5', accent2: '#0369a1', scene: 'daylight', effect: 'reveal', hole: ['#a5a0ff', '#38bdf8'] },
  // Colour themes, from frontend/blackholes
  { id: 'white', name: 'White', accent: '#01679b', accent2: '#b45309', scene: 'daylight', effect: 'reveal', hole: ['#7dd3fc', '#f59e0b'] },
  { id: 'grey', name: 'Grey Black Hole', accent: '#c6c6d6', accent2: '#a855f7', scene: 'black-hole' },
  { id: 'crimson', name: 'Red Crimson', accent: '#ff7a8c', accent2: '#b46bff', scene: 'nebula' },
  { id: 'lavender', name: 'Lavender Black Hole', accent: '#d3a4ff', accent2: '#f472d0', scene: 'black-hole' },
  { id: 'orange', name: 'Orange', accent: '#ff8b3d', accent2: '#fbbf24', scene: 'nebula' },
  { id: 'green', name: 'Green', accent: '#34d399', accent2: '#10b981', scene: 'nebula' },
  { id: 'aqua', name: 'Aqua', accent: '#3fdcf2', accent2: '#5b8dff', scene: 'nebula' },
  { id: 'gold', name: 'Relativistic Gold', accent: '#fbc94a', accent2: '#ff7d54', scene: 'black-hole' },
  { id: 'sapphire', name: 'Midnight Sapphire', accent: '#7fb0ff', accent2: '#38d6c4', scene: 'nebula' },
  { id: 'cyber', name: 'Cyber Neon', accent: '#ff6bb8', accent2: '#06b6d4', scene: 'nebula' },
]

const THEME_KEY = 'vitv-theme'
const STILL_KEY = 'vitv-still-background'
const listeners = new Set<() => void>()
let current = themes[0]
let still = false

function read(key: string) {
  try { return window.localStorage.getItem(key) } catch { return null /* Storage unavailable: use the default. */ }
}
function write(key: string, value: string) {
  try { window.localStorage.setItem(key, value) } catch { /* The choice lasts until reload. */ }
}
const notify = () => listeners.forEach(listener => listener())

function apply(theme: Theme) {
  current = theme
  const { dataset } = document.documentElement
  dataset.theme = theme.id
  if (theme.scene) dataset.scene = theme.scene
  else delete dataset.scene
  notify()
}

/** Called once before the first render, so the page never flashes the wrong colours. */
export function loadTheme() {
  const stored = read(THEME_KEY)
  still = read(STILL_KEY) === 'yes'
  apply(themes.find(theme => theme.id === stored) ?? themes[0])
}

export function setTheme(theme: Theme) {
  apply(theme)
  write(THEME_KEY, theme.id)
}

export function setStillBackground(value: boolean) {
  still = value
  write(STILL_KEY, value ? 'yes' : 'no')
  notify()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const useTheme = () => useSyncExternalStore(subscribe, () => current)
/** The visitor turned off the moving background. */
export const useStillBackground = () => useSyncExternalStore(subscribe, () => still)
