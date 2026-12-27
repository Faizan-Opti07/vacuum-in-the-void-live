// Interaction effects on a top-layer overlay (Req 10.4-10.8, 11.6-11.8, 27.13, 27.14):
// Celebration_Effect bursts, Swallow_Animation, Freeze_Animation / Thaw_Animation.
// Hooks degrade to no-ops (or plain fades) when no <FxOverlayProvider> is mounted.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '../store/ThemeProvider.jsx';
import { THEME_BG } from '../theme/ThemeTransition.jsx';
import { playWarpIn } from './warpIn.js';
import './FxOverlay.css';

export const BURST_MS = 1200;
export const MAX_BURST_PARTICLES = 120;
export const SWALLOW_MS = Object.freeze({ card: 1000, logout: 700, reset: 1300 });
export const SWALLOW_SAFETY_MS = 1500;
export const FREEZE_MS = 500;
const FALLBACK_COLORS = ['#6366f1', '#22d3ee', '#f472b6', '#fbbf24'];

const OverlayContext = createContext(null);

/** Burst style for a Theme (Req 27.13). */
export function burstStyleFor(themeId) {
  if (themeId === 'ice') return 'snowflake';
  if (themeId === 'aurora' || themeId === 'light') return 'confetti';
  return 'supernova';
}

/** Builds the particles of one burst. At most MAX_BURST_PARTICLES. */
export function createBurst({ x, y, style, colors = FALLBACK_COLORS }, rand = Math.random) {
  const pick = () => colors[Math.floor(rand() * colors.length)];
  const particles = [];
  if (style === 'snowflake') {
    for (let i = 0; i < 28; i++) {
      particles.push({
        angle: rand() * Math.PI * 2,
        speed: 120 + rand() * 260,
        size: 6 + rand() * 10,
        spin: (rand() - 0.5) * 6,
        color: pick(),
      });
    }
  } else if (style === 'confetti') {
    for (let i = 0; i < 100; i++) {
      particles.push({
        angle: -Math.PI / 2 + (rand() - 0.5) * 2.2,
        speed: 200 + rand() * 380,
        size: 4 + rand() * 5,
        spin: (rand() - 0.5) * 14,
        color: pick(),
      });
    }
  } else {
    for (let i = 0; i < 90; i++) {
      particles.push({
        angle: rand() * Math.PI * 2,
        speed: 160 + rand() * 420,
        size: 1 + rand() * 2,
        spin: 0,
        color: pick(),
      });
    }
  }
  return { x, y, style, particles: particles.slice(0, MAX_BURST_PARTICLES), age: 0 };
}

/** Draws one burst at progress p in [0, 1]. */
export function drawBurst(ctx, burst, p) {
  const ease = 1 - Math.pow(1 - p, 3);
  const fade = 1 - p;
  ctx.save();
  ctx.translate(burst.x, burst.y);
  if (burst.style === 'supernova') {
    ctx.globalAlpha = fade;
    ctx.strokeStyle = burst.particles[0]?.color ?? FALLBACK_COLORS[3];
    ctx.lineWidth = 4 * fade + 1;
    ctx.beginPath();
    ctx.arc(0, 0, 20 + ease * 260, 0, Math.PI * 2);
    ctx.stroke();
  }
  const t = p * (BURST_MS / 1000);
  for (const q of burst.particles) {
    ctx.globalAlpha = Math.max(0, fade);
    ctx.fillStyle = q.color;
    ctx.strokeStyle = q.color;
    if (burst.style === 'confetti') {
      const px = Math.cos(q.angle) * q.speed * t;
      const py = Math.sin(q.angle) * q.speed * t + 0.5 * 900 * t * t;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(q.spin * t);
      ctx.fillRect(-q.size / 2, -q.size / 4, q.size, q.size / 2);
      ctx.restore();
    } else if (burst.style === 'snowflake') {
      const d = q.speed * ease * 1.2;
      ctx.save();
      ctx.translate(Math.cos(q.angle) * d, Math.sin(q.angle) * d);
      ctx.rotate(q.spin * t);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let arm = 0; arm < 6; arm++) {
        const a = (arm * Math.PI) / 3;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * q.size, Math.sin(a) * q.size);
      }
      ctx.stroke();
      ctx.restore();
    } else {
      const d = q.speed * ease * 1.2;
      ctx.fillRect(Math.cos(q.angle) * d, Math.sin(q.angle) * d, q.size, q.size);
    }
  }
  ctx.restore();
}

function readColors() {
  try {
    const style = getComputedStyle(document.documentElement);
    const colors = [1, 2, 3, 4]
      .map((n) => style.getPropertyValue(`--ff-fx-${n}`).trim())
      .filter((c) => c && c !== 'transparent');
    return colors.length ? colors : FALLBACK_COLORS;
  } catch {
    return FALLBACK_COLORS;
  }
}

function BurstCanvas({ burstsRef, onDone }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      burstsRef.current = [];
      onDone();
      return undefined;
    }
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let last = performance.now();
    let handle = null;
    const loop = () => {
      const now = performance.now();
      const dt = Math.min(now - last, 50);
      last = now;
      ctx.clearRect(0, 0, w, h);
      burstsRef.current = burstsRef.current.filter((b) => b.age < BURST_MS);
      for (const b of burstsRef.current) {
        b.age += dt;
        drawBurst(ctx, b, Math.min(1, b.age / BURST_MS));
      }
      if (burstsRef.current.length === 0) {
        handle = null;
        onDone();
        return;
      }
      handle = requestAnimationFrame(loop);
    };
    handle = requestAnimationFrame(loop);
    return () => {
      if (handle !== null) cancelAnimationFrame(handle);
    };
  }, [burstsRef, onDone]);
  return <canvas ref={canvasRef} className="ff-fx__canvas" />;
}

/** Hosts the burst canvas (mounted only while a burst is alive) and the swallow black holes. */
export function FxOverlayProvider({ children }) {
  const burstsRef = useRef([]);
  const [active, setActive] = useState(false);
  const [holes, setHoles] = useState([]);
  const nextId = useRef(0);

  const burst = useCallback(({ x, y, style }) => {
    const b = createBurst({ x, y, style, colors: readColors() });
    burstsRef.current = [...burstsRef.current, b].slice(-3);
    setActive(true);
  }, []);
  const addHole = useCallback((rect) => {
    nextId.current += 1;
    const id = nextId.current;
    setHoles((list) => [...list, { id, rect }]);
    return () => setHoles((list) => list.filter((h) => h.id !== id));
  }, []);
  const onDone = useCallback(() => setActive(false), []);
  const value = useMemo(() => ({ burst, addHole }), [burst, addHole]);

  return (
    <OverlayContext.Provider value={value}>
      {children}
      <div className="ff-fx" aria-hidden="true">
        {active && <BurstCanvas burstsRef={burstsRef} onDone={onDone} />}
        {holes.map(({ id, rect }) => (
          <div
            key={id}
            className="ff-hole"
            style={{
              left: rect.left + rect.width / 2,
              top: rect.top + rect.height / 2,
              width: Math.min(220, Math.max(80, rect.width / 3)),
              height: Math.min(220, Math.max(80, rect.width / 3)),
            }}
          />
        ))}
      </div>
    </OverlayContext.Provider>
  );
}

function useInteractions() {
  const theme = useTheme();
  return { interactions: theme.gate?.interactions ?? true, themeId: theme.themeId ?? 'black-hole' };
}

/** `celebrate(originEl)` plays the Theme's burst at the element's centre; no-op when effects are off. */
export function useCelebrate() {
  const overlay = useContext(OverlayContext);
  const { interactions, themeId } = useInteractions();
  return useCallback(
    (originEl) => {
      if (!overlay || !interactions) return;
      const rect = originEl?.getBoundingClientRect?.();
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
      overlay.burst({ x, y, style: burstStyleFor(themeId) });
    },
    [overlay, interactions, themeId],
  );
}

/**
 * `swallow()` pulls the element into a small black hole and resolves when the animation ends or after
 * the 1500 ms safety timeout (Req 10.8). The element is inert while it plays (Req 10.7).
 */
export function useSwallow(ref, { durationMs = SWALLOW_MS.card } = {}) {
  const overlay = useContext(OverlayContext);
  const { interactions } = useInteractions();
  return useCallback(
    () =>
      new Promise((resolve) => {
        const el = ref.current;
        if (!el) {
          resolve();
          return;
        }
        el.setAttribute('inert', '');
        el.setAttribute('aria-busy', 'true');
        let anim = null;
        let removeHole = null;
        let done = false;
        const timers = [];
        const finish = () => {
          if (done) return;
          done = true;
          timers.forEach(clearTimeout);
          removeHole?.();
          resolve();
          // Let the caller's state update render before the element is restored.
          setTimeout(() => {
            anim?.cancel?.();
            el.removeAttribute('inert');
            el.removeAttribute('aria-busy');
          }, 60);
        };
        timers.push(setTimeout(finish, SWALLOW_SAFETY_MS));
        const run = interactions ? durationMs : 150;
        if (interactions && overlay) removeHole = overlay.addHole(el.getBoundingClientRect());
        if (typeof el.animate === 'function') {
          try {
            anim = interactions
              ? el.animate(
                  [
                    { transform: 'rotate(0deg) scale(1, 1)', opacity: 1, offset: 0 },
                    { transform: 'rotate(120deg) scale(1.12, 0.8)', opacity: 1, offset: 0.4 },
                    { transform: 'rotate(360deg) scale(0, 0)', opacity: 0, offset: 1 },
                  ],
                  { duration: run, easing: 'ease-in', fill: 'forwards' },
                )
              : el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: run, fill: 'forwards' });
          } catch {
            anim = null;
          }
        }
        timers.push(setTimeout(finish, run));
      }),
    [ref, overlay, interactions, durationMs],
  );
}

/** Edge frost layers shown while an element is frozen, plus drips while it thaws. */
export function FrostOverlay({ state }) {
  if (state === 'thawed') return null;
  return (
    <span className={`ff-frost ff-frost--${state}`} aria-hidden="true">
      <span className="ff-frost__edge ff-frost__edge--top" />
      <span className="ff-frost__edge ff-frost__edge--bottom" />
      <span className="ff-frost__edge ff-frost__edge--left" />
      <span className="ff-frost__edge ff-frost__edge--right" />
      {state === 'thawing' && (
        <>
          <span className="ff-frost__drip" style={{ left: '18%' }} />
          <span className="ff-frost__drip" style={{ left: '52%', animationDelay: '80ms' }} />
          <span className="ff-frost__drip" style={{ left: '81%', animationDelay: '160ms' }} />
        </>
      )}
    </span>
  );
}

/**
 * Freeze/thaw an element (Req 11.6-11.8, 11.11). The frozen state is the `is-frozen` class on the element,
 * so it stays after the animation. `state` is 'thawed' | 'frozen' | 'thawing'; render
 * `<FrostOverlay state={state} />` inside the element.
 */
export function useFreeze(ref, { initialFrozen = false } = {}) {
  const { interactions } = useInteractions();
  const [state, setState] = useState(initialFrozen ? 'frozen' : 'thawed');
  const timer = useRef(null);
  const interactionsRef = useRef(interactions);
  interactionsRef.current = interactions;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.classList.toggle('is-frozen', state === 'frozen');
    el.classList.toggle('is-thawing', state === 'thawing');
  }, [ref, state]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const freeze = useCallback(() => {
    clearTimeout(timer.current);
    setState('frozen');
  }, []);
  const thaw = useCallback(() => {
    clearTimeout(timer.current);
    if (!interactionsRef.current) {
      setState('thawed');
      return;
    }
    setState('thawing');
    timer.current = setTimeout(() => setState('thawed'), FREEZE_MS);
  }, []);
  return { state, freeze, thaw, frozen: state === 'frozen' };
}

/** `warpIn()` plays the sign-in reveal in the active Theme's colours. It returns at once; never await it. */
export function useWarpIn() {
  const { interactions, themeId } = useInteractions();
  return useCallback(() => {
    let accent;
    try {
      accent = getComputedStyle(document.documentElement).getPropertyValue('--ff-accent').trim() || undefined;
    } catch {
      accent = undefined;
    }
    return playWarpIn({ interactions, background: THEME_BG[themeId], accent });
  }, [interactions, themeId]);
}
