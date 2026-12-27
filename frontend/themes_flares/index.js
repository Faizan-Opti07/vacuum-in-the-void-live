// themes_flares: public entry point. Import everything from here, for example:
//   import { ThemeProvider, ThemeTransition, EffectsLayer, useTheme } from './themes_flares/index.js';
// Import './themes_flares/styles/themes.css' once in your global stylesheet (see README.md).

// Theme definitions and helpers
export { THEME_IDS, THEMES } from './theme/themes.js';
export { THEME_KEY, isThemeId, fallbackThemeId, readThemePreference, writeThemePreference } from './theme/preference.js';
export { createQueueState, queueReducer } from './theme/transitionQueue.js';

// Theme state (React context + pure reducer)
export { ThemeProvider, useTheme, REDUCE_EFFECTS_KEY } from './store/ThemeProvider.jsx';
export { createThemeState, themeReducer } from './store/themeReducer.js';

// Theme switch animation overlay
export { ThemeTransition, TRANSITION_MS, MIDPOINT_RATIO, THEME_BG } from './theme/ThemeTransition.jsx';

// Background effects (canvas engine and the four scenes)
export { EffectsLayer } from './effects/EffectsLayer.jsx';
export { EffectsEngine, DEFAULT_SCENES, MAX_DT_MS, MAX_DPR, BUDGET_EVERY_FRAMES } from './effects/engine.js';
export { createAuroraScene } from './effects/scenes/aurora.js';
export { createBlackHoleScene } from './effects/scenes/blackHole.js';
export { createIceScene } from './effects/scenes/ice.js';
export { createSolarFlareScene } from './effects/scenes/solarFlare.js';

// Interaction effects: celebrate burst, swallow, freeze and sign-in warp
export {
  FxOverlayProvider,
  useCelebrate,
  useSwallow,
  useFreeze,
  FrostOverlay,
  useWarpIn,
  createBurst,
  drawBurst,
  burstStyleFor,
  BURST_MS,
  MAX_BURST_PARTICLES,
  SWALLOW_MS,
  FREEZE_MS,
} from './effects/FxOverlay.jsx';
export { playWarpIn, WARP_MS } from './effects/warpIn.js';

// Motion presets and reduced-motion handling
export { FxMotionProvider, useFx, fxPresets, REDUCED_FADE_S } from './effects/motion.jsx';

// Hooks
export { useTilt, tiltFor, MAX_TILT_DEG } from './effects/hooks/useTilt.js';
export { useCountUp, COUNT_UP_MS } from './effects/hooks/useCountUp.js';

// Full-page black hole hero (always uses the black hole scene)
export { BlackHoleHero, HERO_PALETTE } from './effects/BlackHoleHero.jsx';

// Pure logic helpers
export { effectsGate } from './lib/effectsGate.js';
export { particleBudget, baseBudget, THEME_CAPS } from './lib/particleBudget.js';
export { createFrameMeter } from './lib/frameMeter.js';
