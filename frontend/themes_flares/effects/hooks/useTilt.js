// Tilt_Card pointer tracking (Req 27.9, 27.10): rotateX/rotateY of at most 8 degrees,
// only for fine pointers while interactions are on.
import { useCallback, useEffect, useState } from 'react';
import { useMotionValue, useSpring } from 'motion/react';
import { useFx } from '../motion.jsx';

export const MAX_TILT_DEG = 8;

/** Rotation for a pointer position normalised to -1..1 on both axes (clamped to 8 degrees). */
export function tiltFor(x, y) {
  const clamp = (n) => Math.max(-1, Math.min(1, Number.isFinite(n) ? n : 0));
  return { rotateY: clamp(x) * MAX_TILT_DEG, rotateX: -clamp(y) * MAX_TILT_DEG };
}

function finePointer() {
  try {
    return typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(pointer: fine)').matches;
  } catch {
    return false;
  }
}

/**
 * @param {{ current: HTMLElement | null }} ref the card element
 * @returns {{ enabled: boolean, rotateX, rotateY, glareX, glareY, glareOpacity, handlers: object }}
 */
export function useTilt(ref) {
  const { interactions } = useFx();
  const [fine, setFine] = useState(finePointer);
  useEffect(() => {
    if (typeof globalThis.matchMedia !== 'function') return undefined;
    const mql = globalThis.matchMedia('(pointer: fine)');
    const onChange = () => setFine(mql.matches);
    onChange();
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, []);
  const enabled = interactions && fine;

  const spring = { stiffness: 220, damping: 22 };
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const rotateX = useSpring(rx, spring);
  const rotateY = useSpring(ry, spring);
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(50);
  const glareOpacity = useSpring(useMotionValue(0), { stiffness: 200, damping: 25 });

  const onPointerMove = useCallback(
    (event) => {
      const el = ref?.current;
      if (!enabled || !el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = (event.clientX - rect.left) / rect.width;
      const py = (event.clientY - rect.top) / rect.height;
      const next = tiltFor(px * 2 - 1, py * 2 - 1);
      rx.set(next.rotateX);
      ry.set(next.rotateY);
      glareX.set(px * 100);
      glareY.set(py * 100);
      glareOpacity.set(0.35);
    },
    [enabled, ref, rx, ry, glareX, glareY, glareOpacity],
  );
  const onPointerLeave = useCallback(() => {
    rx.set(0);
    ry.set(0);
    glareOpacity.set(0);
  }, [rx, ry, glareOpacity]);

  return { enabled, rotateX, rotateY, glareX, glareY, glareOpacity, handlers: { onPointerMove, onPointerLeave } };
}
