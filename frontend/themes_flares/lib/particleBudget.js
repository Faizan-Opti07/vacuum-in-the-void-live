// Particle_Budget: how many particles the Effects_Layer renders for a theme,
// viewport size and measured mean frame time (Req 9.5 to 9.9).

export const THEME_CAPS = Object.freeze({ 'black-hole': 400, ice: 900, aurora: 160, 'solar-flare': 500, light: 0 });

const REFERENCE_AREA = 1920 * 1080;
const NARROW_WIDTH = 768;
const SLOW_FRAME_MS = 20;
const FAST_FRAME_MS = 14;

// Non-finite or negative values become 0.
function clampNonNegative(value) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function capFor(themeId) {
  return Object.prototype.hasOwnProperty.call(THEME_CAPS, themeId) ? THEME_CAPS[themeId] : 0;
}

// Area-scaled count, at most the theme cap, and at most half the cap while
// the viewport is narrower than 768 px.
export function baseBudget(themeId, width, height) {
  const cap = capFor(themeId);
  const w = clampNonNegative(width);
  const h = clampNonNegative(height);
  // Divide before multiplying so very large sizes do not overflow to Infinity.
  let base = Math.min(cap, Math.round(cap * (w / REFERENCE_AREA) * h));
  if (!Number.isFinite(base)) base = cap;
  if (w < NARROW_WIDTH) base = Math.min(base, Math.floor(cap / 2));
  return base;
}

// Adapts the previous count to the mean frame time: 25% reduction above
// 20 ms down to a floor of 20% of the cap, gradual recovery below 14 ms,
// never above baseBudget.
export function particleBudget({ themeId, width, height, meanFrameMs, previous } = {}) {
  const cap = capFor(themeId);
  const base = baseBudget(themeId, width, height);
  const floorCount = Math.ceil(0.2 * cap);
  const frameMs = clampNonNegative(meanFrameMs);
  // A missing or non-finite previous count means "no history yet".
  const prev = Number.isFinite(previous) ? Math.floor(clampNonNegative(previous)) : base;
  const p = Math.min(prev, base);

  if (frameMs > SLOW_FRAME_MS) {
    return Math.min(base, Math.max(floorCount, Math.floor(p * 0.75)));
  }
  if (frameMs < FAST_FRAME_MS) {
    return Math.min(base, Math.ceil(p * 1.1) + 1);
  }
  return p;
}
