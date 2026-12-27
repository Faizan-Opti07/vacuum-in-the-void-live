// Full-viewport Background_Effects behind the content (Req 9.1, 9.3, 9.12, 12.1).
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../store/ThemeProvider.jsx';
import { EffectsEngine } from './engine.js';
import './EffectsLayer.css';
import './ice.css';
import './aurora.css';
import './solarFlare.css';

const RESIZE_DEBOUNCE_MS = 150;

function readPalette() {
  const style = getComputedStyle(document.documentElement);
  const get = (n) => style.getPropertyValue(`--ff-fx-${n}`).trim() || undefined;
  return { c1: get(1), c2: get(2), c3: get(3), c4: get(4) };
}

export function EffectsLayer() {
  const { themeId, transition, gate } = useTheme();
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const [fallback, setFallback] = useState(false);
  // The scene follows html[data-theme], which switches at the transition midpoint.
  const appliedId = transition?.midpointReached ? transition.to : themeId;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const engine = new EffectsEngine(canvas, { onFallback: () => setFallback(true) });
    engineRef.current = engine;
    let timer = null;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => engine.resize(), RESIZE_DEBOUNCE_MS);
    };
    const fine = globalThis.matchMedia?.('(pointer: fine)')?.matches;
    const onMove = (e) => engine.setPointer({ x: e.clientX, y: e.clientY });
    const onLeave = () => engine.setPointer(null);
    window.addEventListener('resize', onResize);
    if (fine) {
      window.addEventListener('pointermove', onMove, { passive: true });
      document.addEventListener('pointerleave', onLeave);
    }
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    // Wait for ThemeProvider's effect to write html[data-theme] before reading the palette.
    Promise.resolve().then(() => {
      if (!cancelled) engineRef.current?.setTheme(appliedId, readPalette());
    });
    return () => {
      cancelled = true;
    };
  }, [appliedId]);

  useEffect(() => {
    engineRef.current?.setMode(gate.background);
  }, [gate.background]);

  return (
    <div className="ff-effects" aria-hidden="true" data-fx-theme={appliedId} data-fallback={fallback ? 'true' : undefined}>
      <div className="ff-aurora" data-testid="aurora-ribbons">
        <span className="ff-aurora__ribbon ff-aurora__ribbon--1" />
        <span className="ff-aurora__ribbon ff-aurora__ribbon--2" />
        <span className="ff-aurora__ribbon ff-aurora__ribbon--3" />
        <span className="ff-aurora__ribbon ff-aurora__ribbon--4" />
      </div>
      <div className="ff-frost-corners">
        <span className="ff-frost-corner ff-frost-corner--tl" />
        <span className="ff-frost-corner ff-frost-corner--tr" />
        <span className="ff-frost-corner ff-frost-corner--bl" />
        <span className="ff-frost-corner ff-frost-corner--br" />
      </div>
      <canvas ref={canvasRef} className="ff-effects__canvas" />
    </div>
  );
}
