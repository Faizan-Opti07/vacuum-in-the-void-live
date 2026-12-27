// Theme catalogue (Req 7.1, 12.4).
// Keep THEME_IDS in sync with public/theme-boot.js (checked by a unit test).

/** @typedef {'black-hole' | 'ice' | 'aurora' | 'solar-flare' | 'light'} ThemeId */
/** @typedef {'suck-in' | 'freeze' | 'reveal' | 'flare'} TransitionKind */

/** @type {ReadonlyArray<ThemeId>} */
export const THEME_IDS = Object.freeze(['solar-flare', 'black-hole', 'ice', 'aurora', 'light']);

/**
 * Display name and the Theme_Transition played when switching to the Theme (Req 8.1–8.3).
 * @type {Readonly<Record<ThemeId, Readonly<{ name: string, transition: TransitionKind }>>>}
 */
export const THEMES = Object.freeze({
  'solar-flare': Object.freeze({ name: 'Solar Flare', transition: 'flare' }),
  'black-hole': Object.freeze({ name: 'Black Hole', transition: 'suck-in' }),
  ice: Object.freeze({ name: 'Ice', transition: 'freeze' }),
  aurora: Object.freeze({ name: 'Aurora', transition: 'reveal' }),
  light: Object.freeze({ name: 'Light (accessible)', transition: 'reveal' }),
});
