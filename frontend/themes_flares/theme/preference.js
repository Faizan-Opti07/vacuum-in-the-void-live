// Theme_Preference read/write (Req 7.3, 7.4, 7.5, 7.7).
// Mirrors the fallback rule in public/theme-boot.js.
import { THEME_IDS } from './themes.js';

export const THEME_KEY = 'fixflow.theme';

/**
 * @param {unknown} value
 * @returns {value is import('./themes.js').ThemeId}
 */
export function isThemeId(value) {
  return typeof value === 'string' && THEME_IDS.includes(value);
}

/**
 * Theme used when no valid Theme_Preference is stored (Req 7.4).
 * @param {boolean} prefersDark result of `prefers-color-scheme: dark`
 * @returns {import('./themes.js').ThemeId}
 */
export function fallbackThemeId(prefersDark) {
  void prefersDark; // Solar Flare is the default whatever the colour scheme; Light stays selectable.
  return 'solar-flare';
}

/**
 * Reads the stored Theme_Preference. An invalid stored value is removed and the
 * fallback Theme is returned (Req 7.5). Storage errors (privacy mode) also fall back.
 * @param {Pick<Storage, 'getItem' | 'removeItem'> | null | undefined} storage
 * @param {boolean} prefersDark
 * @returns {import('./themes.js').ThemeId}
 */
export function readThemePreference(storage, prefersDark) {
  try {
    const stored = storage ? storage.getItem(THEME_KEY) : null;
    if (stored !== null && stored !== undefined) {
      if (isThemeId(stored)) return stored;
      storage.removeItem(THEME_KEY);
    }
  } catch {
    // Storage unavailable: use the media-query fallback.
  }
  return fallbackThemeId(Boolean(prefersDark));
}

/**
 * Stores a Theme identifier as the Theme_Preference (Req 7.3).
 * Invalid identifiers are not written.
 * @param {Pick<Storage, 'setItem'> | null | undefined} storage
 * @param {unknown} themeId
 * @returns {boolean} true when the value was written
 */
export function writeThemePreference(storage, themeId) {
  if (!storage || !isThemeId(themeId)) return false;
  try {
    storage.setItem(THEME_KEY, themeId);
    return true;
  } catch {
    return false;
  }
}
