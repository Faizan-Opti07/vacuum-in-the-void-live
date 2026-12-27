// Sign-in "warp-in": the screen starts covered in the theme's background and a glowing black-hole
// ring opens from the centre, revealing the page (zoom-out reveal). Vanilla DOM, ≤ 800 ms.
// It never blocks navigation: callers navigate right after calling it, and the overlay removes
// itself with a timer even when the Web Animations API is missing or throws.
export const WARP_MS = 800;
export const WARP_REDUCED_MS = 150;

/**
 * @param {{ interactions: boolean, background?: string, accent?: string }} options
 * @returns {() => void} cancel function (removes the overlay immediately)
 */
export function playWarpIn({ interactions, background = '#05030a', accent = '#ffb35c' } = {}) {
  if (typeof document === 'undefined') return () => {};
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  const duration = interactions ? WARP_MS : WARP_REDUCED_MS;
  const size = '320vmax';
  Object.assign(el.style, {
    position: 'fixed',
    zIndex: '80',
    pointerEvents: 'none',
    left: '50%',
    top: '50%',
    width: size,
    height: size,
    marginLeft: `-${parseFloat(size) / 2}vmax`,
    marginTop: `-${parseFloat(size) / 2}vmax`,
    borderRadius: '50%',
    background: interactions
      ? `radial-gradient(circle closest-side, transparent 0 52%, #000 53.5%, ${accent} 55.5%, ${background} 60%, ${background} 100%)`
      : background,
    // Reduced effects: full-viewport plain fade instead of the ring.
    ...(interactions ? {} : { width: '100vw', height: '100vh', left: '0', top: '0', margin: '0', borderRadius: '0' }),
  });
  document.body.appendChild(el);
  let anim = null;
  try {
    anim = interactions
      ? el.animate(
          [
            { transform: 'scale(0.02) rotate(0deg)', opacity: 1 },
            { transform: 'scale(1) rotate(120deg)', opacity: 1, offset: 0.9 },
            { transform: 'scale(1.05) rotate(140deg)', opacity: 0 },
          ],
          { duration, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', fill: 'forwards' },
        )
      : el.animate([{ opacity: 1 }, { opacity: 0 }], { duration, fill: 'forwards' });
  } catch {
    anim = null;
  }
  const remove = () => {
    clearTimeout(timer);
    try {
      anim?.cancel?.();
    } catch {
      /* ignore */
    }
    el.remove();
  };
  const timer = setTimeout(remove, duration + 50); // also covers a missing Web Animations API
  return remove;
}
