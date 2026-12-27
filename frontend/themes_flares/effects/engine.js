// Effects_Layer engine: one requestAnimationFrame loop drawing the active scene on a Canvas 2D
// context (Req 9.1-9.4, 9.10, 9.12, 9.14).
import { createFrameMeter } from '../lib/frameMeter.js';
import { particleBudget } from '../lib/particleBudget.js';
import { createAuroraScene } from './scenes/aurora.js';
import { createBlackHoleScene } from './scenes/blackHole.js';
import { createIceScene } from './scenes/ice.js';
import { createSolarFlareScene } from './scenes/solarFlare.js';

export const MAX_DT_MS = 50;
export const MAX_DPR = 2;
export const BUDGET_EVERY_FRAMES = 60;

/** `light` has no scene: it stays static. */
export const DEFAULT_SCENES = Object.freeze({
  'black-hole': () => createBlackHoleScene(),
  ice: createIceScene,
  aurora: createAuroraScene,
  'solar-flare': createSolarFlareScene,
});

export class EffectsEngine {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} [options]
   * @param {() => void} [options.onFallback] called when no 2D context exists or drawing throws
   * @param {Record<string, () => object>} [options.scenes]
   * @param {() => number} [options.now]
   * @param {(cb: FrameRequestCallback) => number} [options.raf]
   * @param {(id: number) => void} [options.caf]
   * @param {{ width: number, height: number }} [options.size] overrides the canvas size (tests, hero)
   * @param {string} [options.themeId] initial scene
   * @param {object} [options.sceneOptions] passed to the scene factory
   */
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.onFallback = options.onFallback;
    this.scenes = options.scenes ?? DEFAULT_SCENES;
    this.now = options.now ?? (() => performance.now());
    this.raf = options.raf ?? ((cb) => globalThis.requestAnimationFrame(cb));
    this.caf = options.caf ?? ((id) => globalThis.cancelAnimationFrame(id));
    this.sizeOverride = options.size ?? null;
    this.meter = createFrameMeter(60);
    this.mode = 'static';
    this.themeId = null;
    this.scene = null;
    this.palette = undefined;
    this.pointer = null;
    this.count = 0;
    this.frame = 0;
    this.last = 0;
    this.handle = null;
    this.width = 0;
    this.height = 0;
    this.failed = false;
    this.destroyed = false;
    this.ctx = null;
    try {
      this.ctx = canvas.getContext('2d');
    } catch {
      this.ctx = null;
    }
    if (!this.ctx) {
      this.failed = true;
      this.onFallback?.();
      return;
    }
    this._measure();
  }

  _measure() {
    const dpr = Math.min(globalThis.devicePixelRatio || 1, MAX_DPR);
    const w = this.sizeOverride?.width ?? (this.canvas.clientWidth || globalThis.innerWidth || 1);
    const h = this.sizeOverride?.height ?? (this.canvas.clientHeight || globalThis.innerHeight || 1);
    this.width = Math.max(1, Math.round(w));
    this.height = Math.max(1, Math.round(h));
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _budget(previous) {
    return particleBudget({
      themeId: this.themeId,
      width: this.width,
      height: this.height,
      meanFrameMs: this.meter.mean(),
      previous,
    });
  }

  _initScene() {
    if (!this.scene) return;
    this.count = this._budget(undefined);
    this.scene.init(this.width, this.height, this.count, this.palette);
  }

  /** Swaps the scene. Calling it again for the same theme only updates the palette. */
  setTheme(themeId, palette) {
    if (this.destroyed || this.failed) return;
    this.palette = palette ?? this.palette;
    if (themeId === this.themeId && this.scene) return;
    this.themeId = themeId;
    this.scene = this.scenes[themeId]?.() ?? null;
    this._guard(() => {
      this._initScene();
      this._refresh();
    });
  }

  /** @param {'animate' | 'static' | 'paused'} mode */
  setMode(mode) {
    if (this.destroyed || this.failed || mode === this.mode) return;
    this.mode = mode;
    this._refresh();
  }

  setPointer(point) {
    this.pointer = point ?? null;
  }

  /** Short pulse at a canvas point (scenes that support it, e.g. the login black hole). */
  pulse(point) {
    if (this.mode === 'animate') this.scene?.pulse?.(point.x, point.y);
  }
  resize() {
    if (this.destroyed || this.failed) return;
    this._guard(() => {
      this._measure();
      this._initScene();
      if (this.mode !== 'animate') this._drawStill();
    });
  }

  destroy() {
    this._cancel();
    this.destroyed = true;
    this.scene = null;
  }

  _cancel() {
    if (this.handle !== null) {
      this.caf(this.handle);
      this.handle = null;
    }
  }

  _clear() {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  _drawStill() {
    if (this.scene) this.scene.drawStatic(this.ctx);
    else this._clear();
  }

  _refresh() {
    this._cancel();
    if (this.mode === 'animate') {
      if (!this.scene) {
        this._clear();
        return;
      }
      this.last = this.now();
      this.handle = this.raf(this._tick);
    } else if (this.mode === 'static') {
      this._drawStill();
    }
  }

  _guard(fn) {
    try {
      fn();
    } catch {
      this._fail();
    }
  }

  _fail() {
    this._cancel();
    this.failed = true;
    this.onFallback?.();
  }

  _tick = () => {
    this.handle = null;
    if (this.destroyed || this.failed || this.mode !== 'animate' || !this.scene) return;
    try {
      const t = this.now();
      const dt = Math.min(Math.max(t - this.last, 0), MAX_DT_MS);
      this.last = t;
      this.meter.push(dt);
      this.frame += 1;
      if (this.frame % BUDGET_EVERY_FRAMES === 0) {
        const next = this._budget(this.count);
        if (next !== this.count) {
          this.count = next;
          this.scene.setCount(next);
        }
      }
      this.scene.step(dt, this.pointer);
      this.scene.draw(this.ctx);
    } catch {
      this._fail();
      return;
    }
    this.handle = this.raf(this._tick);
  };
}
