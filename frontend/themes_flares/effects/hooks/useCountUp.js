// Number count-up from 0 to the target (Req 14.7): 800 ms ease-out.
// With interactions off the final value is returned immediately.
import { useEffect, useState } from 'react';
import { animate } from 'motion/react';
import { useFx } from '../motion.jsx';

export const COUNT_UP_MS = 800;

export function useCountUp(value, durationMs = COUNT_UP_MS) {
  const { interactions } = useFx();
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [shown, setShown] = useState(interactions ? 0 : target);
  useEffect(() => {
    if (!interactions) return undefined;
    const controls = animate(0, target, {
      duration: durationMs / 1000,
      ease: 'easeOut',
      onUpdate: (v) => setShown(Math.round(v)),
      onComplete: () => setShown(target),
    });
    return () => controls.stop();
  }, [target, durationMs, interactions]);
  return interactions ? shown : target;
}
