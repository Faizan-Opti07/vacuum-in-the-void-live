// Helpers shared by the Effects_Layer scenes.

/** Deterministic PRNG so static frames are identical on every draw (Req 9.14). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEFAULT_PALETTE = Object.freeze({
  c1: '#ffffff',
  c2: '#cccccc',
  c3: '#aaaaaa',
  c4: '#888888',
});

/** '#rrggbb' to [r, g, b], or `fallback` for any other string. */
export function hexToRgb(value, fallback = [255, 255, 255]) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(value ?? '').trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Creates an offscreen canvas, or null when the environment cannot (Req 9.12). */
export function makeCanvas(w, h) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w));
    canvas.height = Math.max(1, Math.round(h));
    return canvas.getContext('2d') ? canvas : null;
  } catch {
    return null;
  }
}

/**
 * Displacement from a pointer. `sign` +1 pushes the point away, -1 pulls it in.
 * Returns the [dx, dy] impulse in px for a point at (x, y).
 */
export function pointerImpulse(pointer, x, y, radius, strength, sign) {
  if (!pointer) return null;
  const ox = x - pointer.x;
  const oy = y - pointer.y;
  const d = Math.hypot(ox, oy);
  if (d >= radius || d === 0) return null;
  const f = (1 - d / radius) * strength * sign;
  return [(ox / d) * f, (oy / d) * f];
}
