// Animated black hole for the Login and Register pages (Req 13.3). It reuses the Black Hole scene
// with pointer deflection and always uses the Black Hole palette, whatever the active Theme is.
import { useEffect, useRef, useState } from 'react';
import { EffectsEngine } from './engine.js';
import { createBlackHoleScene } from './scenes/blackHole.js';
import { useTheme } from '../store/ThemeProvider.jsx';
import './BlackHoleHero.css';

export const HERO_PALETTE = Object.freeze({ c1: '#ffb35c', c2: '#ff5e7e', c3: '#fff1d6', c4: '#e9e4ff' });
const HERO_SCENES = { 'black-hole': () => createBlackHoleScene({ pointerMode: 'deflect' }) };

export function BlackHoleHero() {
  const { gate } = useTheme();
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const [fallback, setFallback] = useState(false);
  // Pointer interaction is off when effects are reduced (the engine is not animating then either).
  const interactiveRef = useRef(gate.interactions);
  interactiveRef.current = gate.interactions;

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box) return undefined;
    const engine = new EffectsEngine(canvas, { scenes: HERO_SCENES, onFallback: () => setFallback(true) });
    engineRef.current = engine;
    engine.setTheme('black-hole', HERO_PALETTE);
    let timer = null;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => engine.resize(), 150);
    };
    const observer = new ResizeObserver(onResize);
    observer.observe(box);
    const local = (e) => {
      const r = box.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onMove = (e) => {
      if (interactiveRef.current) engine.setPointer(local(e));
    };
    const onDown = (e) => {
      if (!interactiveRef.current) return;
      const p = local(e);
      engine.setPointer(p);
      engine.pulse(p);
    };
    const onLeave = () => engine.setPointer(null);
    box.addEventListener('pointermove', onMove);
    box.addEventListener('pointerdown', onDown);
    box.addEventListener('pointerleave', onLeave);
    box.addEventListener('pointercancel', onLeave);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      box.removeEventListener('pointermove', onMove);
      box.removeEventListener('pointerdown', onDown);
      box.removeEventListener('pointerleave', onLeave);
      box.removeEventListener('pointercancel', onLeave);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setMode(gate.background);
  }, [gate.background]);

  return (
    <div ref={boxRef} className="ff-auth__blackhole" role="img" aria-label="Black hole illustration" data-fallback={fallback ? 'true' : undefined}>
      {/* The CSS gradient on the box is the static fallback (no 2D context). */}
      <canvas
        ref={canvasRef}
        className="ff-auth__blackhole-canvas"
        aria-hidden="true"
        hidden={fallback}
      />
    </div>
  );
}
