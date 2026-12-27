// Theme_Transition overlay (Req 8.1-8.5): suck-in for Black Hole, frost for Ice, circular reveal for
// Aurora and Light, and a crossfade of at most 150 ms when effects are off. It never unmounts the
// page; it only animates the #ff-stage wrapper and a pointer-events-none overlay (Req 8.6).
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../store/ThemeProvider.jsx';
import './ThemeTransition.css';

export const TRANSITION_MS = Object.freeze({ 'suck-in': 800, freeze: 800, reveal: 600, flare: 700, crossfade: 150 });
/** Fraction of the duration at which the new Theme is applied. */
export const MIDPOINT_RATIO = Object.freeze({ 'suck-in': 380 / 800, freeze: 0.5, reveal: 0.55, flare: 0.5, crossfade: 0.5 });

/** --ff-bg of each Theme, for the layers that cover the switch (kept in sync with tokens.css). */
export const THEME_BG = Object.freeze({
  'black-hole': '#05030a',
  ice: '#061a2e',
  aurora: '#040d14',
  'solar-flare': '#120405',
  light: '#f6f7fb',
});

/** Runs a Web Animation when the browser supports it; the timers below do not depend on it. */
function play(el, keyframes, options) {
  if (!el || typeof el.animate !== 'function') return null;
  try {
    return el.animate(keyframes, { fill: 'forwards', ...options });
  } catch {
    return null;
  }
}

function animateRun(run, root, stage) {
  const cancels = [];
  const add = (anim) => anim && cancels.push(() => anim.cancel());
  const total = TRANSITION_MS[run.kind];
  const mid = Math.round(total * MIDPOINT_RATIO[run.kind]);
  const q = (sel) => root.querySelector(sel);
  if (run.kind === 'suck-in') {
    if (stage) {
      stage.style.transformOrigin = `50% ${window.scrollY + window.innerHeight / 2}px`;
      add(play(stage, [
        { transform: 'rotate(0deg) scale(1)', opacity: 1 },
        { transform: 'rotate(200deg) scale(0.02)', opacity: 0.2 },
      ], { duration: mid, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' }));
      add(play(stage, [
        { transform: 'rotate(-160deg) scale(0.02)', opacity: 0.2 },
        { transform: 'rotate(0deg) scale(1)', opacity: 1 },
      ], { duration: total - mid, delay: mid, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }));
      cancels.push(() => {
        stage.style.transformOrigin = '';
      });
    }
    const hole = q('.ff-tt__hole');
    add(play(hole, [{ transform: 'scale(0)', opacity: 1 }, { transform: 'scale(1)', opacity: 1 }], { duration: mid }));
    add(play(hole, [{ opacity: 1 }, { opacity: 0 }], { duration: total - mid, delay: mid }));
  } else if (run.kind === 'freeze') {
    for (const side of ['top', 'right', 'bottom', 'left']) {
      const el = q(`.ff-tt__frost--${side}`);
      const axis = side === 'top' || side === 'bottom' ? 'scaleY' : 'scaleX';
      add(play(el, [{ transform: `${axis}(0)`, opacity: 1 }, { transform: `${axis}(1)`, opacity: 1 }], { duration: mid }));
      add(play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: total - mid, delay: mid }));
    }
  } else if (run.kind === 'reveal') {
    const circle = q('.ff-tt__circle');
    add(play(circle, [{ transform: 'translate(-50%, -50%) scale(0)', opacity: 1 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }], { duration: mid, easing: 'ease-out' }));
    add(play(circle, [{ opacity: 1 }, { opacity: 0 }], { duration: total - mid, delay: mid }));
  } else if (run.kind === 'flare') {
    const burst = q('.ff-tt__flare');
    add(play(burst, [{ transform: 'translate(-50%, -50%) scale(0)', opacity: 1 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }], { duration: mid, easing: 'ease-in' }));
    add(play(burst, [{ opacity: 1 }, { opacity: 0 }], { duration: total - mid, delay: mid }));
  } else {
    const layer = q('.ff-tt__fade');
    add(play(layer, [{ opacity: 0 }, { opacity: 1 }], { duration: mid }));
    add(play(layer, [{ opacity: 1 }, { opacity: 0 }], { duration: total - mid, delay: mid }));
  }
  return () => cancels.forEach((c) => c());
}

let runCounter = 0;

export function ThemeTransition() {
  const { transition, gate, transitionMidpoint, finishTransition } = useTheme();
  const [run, setRun] = useState(null);
  const rootRef = useRef(null);
  const latest = useRef({});
  latest.current = { transition, interactions: gate.interactions, transitionMidpoint, finishTransition };
  const to = transition?.to ?? null;

  // A new target (including a queued one that starts after the previous finishes) starts a new run.
  useEffect(() => {
    if (to === null) {
      // Never leave an overlay behind once the store has no running transition.
      setRun((r) => (r && r.kind === 'crossfade' ? r : null));
      return;
    }
    const { transition: t, interactions } = latest.current;
    runCounter += 1;
    setRun({
      id: runCounter,
      kind: interactions ? t.kind : 'crossfade',
      to,
      origin: t.origin ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 },
    });
  }, [to]);

  const runId = run?.id ?? null;
  useEffect(() => {
    if (!run || !rootRef.current) return undefined;
    const total = TRANSITION_MS[run.kind];
    const mid = Math.round(total * MIDPOINT_RATIO[run.kind]);
    const stage = document.getElementById('ff-stage');
    const stop = animateRun(run, rootRef.current, stage);
    // With effects off the Theme store already finished the switch; only animated runs dispatch.
    const drives = run.kind !== 'crossfade';
    const midTimer = drives ? setTimeout(() => latest.current.transitionMidpoint(), mid) : null;
    const endTimer = setTimeout(() => {
      if (drives) latest.current.finishTransition();
      stop();
      setRun((r) => (r && r.id === run.id ? null : r));
    }, total);
    return () => {
      clearTimeout(midTimer);
      clearTimeout(endTimer);
      stop();
    };
    // `run` is identified by its id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId]);

  if (!run) return null;
  const { x, y } = run.origin;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  return (
    <div ref={rootRef} className="ff-tt" data-kind={run.kind} aria-hidden="true">
      {run.kind === 'suck-in' && <div className="ff-tt__hole" />}
      {run.kind === 'freeze' && (
        <>
          <div className="ff-tt__frost ff-tt__frost--top" />
          <div className="ff-tt__frost ff-tt__frost--right" />
          <div className="ff-tt__frost ff-tt__frost--bottom" />
          <div className="ff-tt__frost ff-tt__frost--left" />
        </>
      )}
      {run.kind === 'reveal' && (
        <div
          className="ff-tt__circle"
          style={{ left: x, top: y, width: radius * 2, height: radius * 2, background: THEME_BG[run.to] }}
        />
      )}
      {run.kind === 'flare' && (
        <div
          className="ff-tt__flare"
          style={{ left: x, top: y, width: radius * 2, height: radius * 2, '--ff-tt-bg': THEME_BG[run.to] }}
        />
      )}
      {run.kind === 'crossfade' && <div className="ff-tt__fade" style={{ background: THEME_BG[run.to] }} />}
    </div>
  );
}
