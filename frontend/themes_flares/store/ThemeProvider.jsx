// Theme_Engine provider (Req 7.3, 8.5, 9.13, 9.15, 9.16).
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer } from 'react';
import { effectsGate } from '../lib/effectsGate.js';
import { readThemePreference, writeThemePreference } from '../theme/preference.js';
import { createThemeState, themeReducer } from './themeReducer.js';

export const REDUCE_EFFECTS_KEY = 'fixflow.reduceEffects';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const DARK_QUERY = '(prefers-color-scheme: dark)';
/** Safety net: finish a transition nobody animated (the ThemeTransition component finishes it normally). */
const TRANSITION_TIMEOUT_MS = 1500;

const ThemeContext = createContext(null);

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function matches(query) {
  try {
    return typeof globalThis.matchMedia === 'function' && globalThis.matchMedia(query).matches;
  } catch {
    return false;
  }
}

function readReduceEffects() {
  try {
    return storage()?.getItem(REDUCE_EFFECTS_KEY) === 'true';
  } catch {
    return false;
  }
}

function initThemeState() {
  return createThemeState({
    themeId: readThemePreference(storage(), matches(DARK_QUERY)),
    reduceEffects: readReduceEffects(),
    systemReducedMotion: matches(REDUCED_MOTION_QUERY),
    pageVisible: typeof document === 'undefined' || document.visibilityState !== 'hidden',
  });
}

export function ThemeProvider({ children }) {
  const [state, dispatch] = useReducer(themeReducer, undefined, initThemeState);

  // html[data-theme]: the new Theme is applied at the transition midpoint (or when no transition runs).
  const appliedThemeId =
    state.transition && state.transition.midpointReached ? state.transition.to : state.themeId;
  useEffect(() => {
    document.documentElement.dataset.theme = appliedThemeId;
  }, [appliedThemeId]);

  // Persist the Theme_Preference once the Theme is active (Req 7.3).
  useEffect(() => {
    writeThemePreference(storage(), state.themeId);
  }, [state.themeId]);

  useEffect(() => {
    try {
      storage()?.setItem(REDUCE_EFFECTS_KEY, String(state.reduceEffects));
    } catch {
      // Storage unavailable: the setting lasts for this page load only.
    }
  }, [state.reduceEffects]);

  useEffect(() => {
    if (typeof globalThis.matchMedia !== 'function') return undefined;
    const mql = globalThis.matchMedia(REDUCED_MOTION_QUERY);
    const onChange = (event) =>
      dispatch({ type: 'SYSTEM_MOTION_CHANGED', value: event?.matches ?? mql.matches });
    dispatch({ type: 'SYSTEM_MOTION_CHANGED', value: mql.matches });
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const onVisibility = () =>
      dispatch({ type: 'VISIBILITY_CHANGED', value: document.visibilityState !== 'hidden' });
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const gate = useMemo(
    () =>
      effectsGate({
        reducedMotion: state.systemReducedMotion,
        reduceEffects: state.reduceEffects,
        pageVisible: state.pageVisible,
      }),
    [state.systemReducedMotion, state.reduceEffects, state.pageVisible],
  );

  // Without animated effects there is nothing to wait for: finish transitions at once.
  const transitionTo = state.transition?.to ?? null;
  useEffect(() => {
    if (transitionTo === null) return undefined;
    if (!gate.interactions) {
      dispatch({ type: 'TRANSITION_MIDPOINT' });
      dispatch({ type: 'TRANSITION_FINISHED' });
      return undefined;
    }
    const timer = setTimeout(() => {
      dispatch({ type: 'TRANSITION_MIDPOINT' });
      dispatch({ type: 'TRANSITION_FINISHED' });
    }, TRANSITION_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [transitionTo, gate.interactions]);

  // CSS hook for decorative animations (styles/effects.css).
  useEffect(() => {
    document.documentElement.dataset.effects = gate.interactions ? 'on' : 'off';
  }, [gate.interactions]);
  const selectTheme = useCallback(
    (id, origin = null) => dispatch({ type: 'THEME_REQUESTED', id, origin }),
    [],
  );
  const transitionMidpoint = useCallback(() => dispatch({ type: 'TRANSITION_MIDPOINT' }), []);
  const finishTransition = useCallback(() => dispatch({ type: 'TRANSITION_FINISHED' }), []);
  const setReduceEffects = useCallback((value) => dispatch({ type: 'REDUCE_EFFECTS_SET', value }), []);

  const value = useMemo(
    () => ({
      themeId: state.themeId,
      queuedThemeId: state.queuedThemeId,
      transition: state.transition,
      reduceEffects: state.reduceEffects,
      systemReducedMotion: state.systemReducedMotion,
      pageVisible: state.pageVisible,
      // The toggle shows "on" while the system preference is active (Req 9.15).
      reduceEffectsDisplayed: state.reduceEffects || state.systemReducedMotion,
      gate,
      selectTheme,
      transitionMidpoint,
      finishTransition,
      setReduceEffects,
    }),
    [state, gate, selectTheme, transitionMidpoint, finishTransition, setReduceEffects],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside <ThemeProvider>');
  return value;
}
