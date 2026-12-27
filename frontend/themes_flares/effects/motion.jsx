// Motion presets gated by the Effects_Gate (Req 27.5, 27.14).
// With interactions on, presets are springs and 150-300 ms tweens. With interactions off
// every preset becomes a fade of at most 150 ms and no transform is animated.
import { createContext, useContext, useMemo } from 'react';
import { MotionConfig } from 'motion/react';
import { useTheme } from '../store/ThemeProvider.jsx';

/** Longest transition used when interactions are off (Req 27.14). */
export const REDUCED_FADE_S = 0.15;

const FULL = Object.freeze({
  interactions: true,
  fast: { duration: 0.15, ease: 'easeOut' },
  base: { duration: 0.25, ease: 'easeOut' },
  slow: { duration: 0.6, ease: 'easeOut' },
  spring: { type: 'spring', stiffness: 380, damping: 26 },
  pop: {
    initial: { opacity: 0, scale: 0.95 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.95 },
  },
  slideUp: {
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: 12 },
  },
  fade: { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } },
});

const FADE = { duration: REDUCED_FADE_S, ease: 'linear' };
const REDUCED = Object.freeze({
  interactions: false,
  fast: FADE,
  base: FADE,
  slow: FADE,
  spring: FADE,
  pop: FULL.fade,
  slideUp: FULL.fade,
  fade: FULL.fade,
});

/** Presets for a given interactions flag. */
export function fxPresets(interactions) {
  return interactions ? FULL : REDUCED;
}

const FxContext = createContext(FULL);

/** Provides presets from the Theme_Engine gate and configures Motion's reduced-motion mode. */
export function FxMotionProvider({ children, interactions }) {
  const { gate } = useTheme();
  const enabled = interactions ?? gate.interactions;
  const value = useMemo(() => fxPresets(enabled), [enabled]);
  return (
    <FxContext.Provider value={value}>
      <MotionConfig reducedMotion={enabled ? 'never' : 'always'}>{children}</MotionConfig>
    </FxContext.Provider>
  );
}

/** Motion presets for the current effects state. Defaults to full effects without a provider. */
export function useFx() {
  return useContext(FxContext);
}
