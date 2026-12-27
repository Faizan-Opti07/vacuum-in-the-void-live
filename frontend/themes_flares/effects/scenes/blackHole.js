// Black Hole scene (Req 10.1, 10.2, 10.3, 13.3): a pure black event horizon with a thin photon ring,
// a tilted accretion disk with Doppler beaming, the far side of the disk lensed over the top and
// bottom of the hole, a soft bloom, orbiting matter streaks, and background stars that are bent,
// streaked and dimmed around the hole with slight parallax.
import { DEFAULT_PALETTE, hexToRgb, makeCanvas, mulberry32, pointerImpulse } from './util.js';

export const CORE_RATIO = 0.11; // core radius = 0.11 x min(w, h) (Req 10.1)
export const RESPAWN_RATIO = 0.2; // stars closer than 0.2 x min(w, h) respawn at the edge
export const DISK_PERIOD_S = 30;
export const RING_PERIOD_S = 3;
const K_ANGULAR = 0.06; // omega = K / rn^1.5 (rad/s, rn = r / min(w, h))
const C_RADIAL = 0.012; // v = C / sqrt(rn) (min-units per second)
const TILT = 0.28; // vertical squash of the disk ellipse
const DISK_IN = 1.45; // inner / outer disk radius in core radii
const DISK_OUT = 3.9;
const LENS_OUT = 2.5;

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/**
 * @param {{ pointerMode?: 'pull' | 'deflect' }} [options] `deflect` is used by the login hero (Req 13.3).
 */
export function createBlackHoleScene({ pointerMode = 'pull' } = {}) {
  let w = 0;
  let h = 0;
  let cx = 0;
  let cy = 0;
  let unit = 0;
  let core = 0;
  let palette = DEFAULT_PALETTE;
  let t = 0;
  let stars = [];
  let matter = [];
  let diskSprite = null;
  let lensSprite = null;
  let bloomSprite = null;
  let far = null;
  let parX = 0;
  let parY = 0;
  let tx = 0;
  let ty = 0;
  // Hero interactivity (pointerMode 'deflect'): disk/lens offset, glow, and click pulse.
  const interactive = pointerMode === 'deflect';
  let offX = 0;
  let offY = 0;
  let glow = 0;
  let pulse = null; // { x, y, age } in seconds

  const edgeStar = (rand = Math.random) => {
    // A random point on the viewport border, expressed in polar coordinates around the core.
    const side = Math.floor(rand() * 4);
    const x = side === 0 ? 0 : side === 1 ? w : rand() * w;
    const y = side === 2 ? 0 : side === 3 ? h : rand() * h;
    return makeStar(Math.max(1, Math.hypot(x - cx, y - cy)), Math.atan2(y - cy, x - cx), rand);
  };
  const makeStar = (r, a, rand = Math.random) => ({
    r,
    a,
    size: 1 + rand() * 1.6,
    alpha: 0.5 + rand() * 0.5,
    z: 0.6 + rand(), // parallax depth
    dx: 0,
    dy: 0,
  });
  const randomStar = (rand = Math.random) => {
    const rMax = Math.hypot(w, h) / 2;
    const r = RESPAWN_RATIO * unit + rand() * Math.max(1, rMax - RESPAWN_RATIO * unit);
    return makeStar(r, rand() * Math.PI * 2, rand);
  };
  const makeMatter = (rand = Math.random) => {
    const k = Math.pow(rand(), 0.8);
    return { a: rand() * Math.PI * 2, r: core * (DISK_IN + 0.1 + k * (DISK_OUT - DISK_IN - 0.3)), hot: rand() };
  };
  // Keplerian: angular speed grows towards the centre.
  const omegaOf = (r) => 2.2 * Math.pow(core / r, 1.5);

  /** Doppler overlay: approaching (left) side hot and bright, receding (right) side dim and red. */
  function beam(g, half) {
    g.globalCompositeOperation = 'source-atop';
    const grad = g.createLinearGradient(-half, 0, half, 0);
    grad.addColorStop(0, 'rgba(255,244,224,0.55)');
    grad.addColorStop(0.45, 'rgba(255,200,140,0)');
    grad.addColorStop(0.55, 'rgba(60,4,0,0.1)');
    grad.addColorStop(1, 'rgba(40,0,0,0.72)');
    g.fillStyle = grad;
    g.fillRect(-half, -half, half * 2, half * 2);
    g.globalCompositeOperation = 'source-over';
  }

  function buildSprites() {
    const hot = hexToRgb(palette.c3, [255, 241, 214]);
    const mid = hexToRgb(palette.c1, [255, 179, 92]);
    const deep = hexToRgb(palette.c2, [255, 94, 126]);

    // Tilted disk (ellipse annulus), Doppler shaded.
    const R = Math.max(8, core * DISK_OUT);
    diskSprite = makeCanvas(R * 2, R * 2);
    if (diskSprite) {
      const g = diskSprite.getContext('2d');
      g.translate(R, R);
      g.save();
      g.scale(1, TILT);
      const inner = (core * DISK_IN) / R;
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, R);
      grad.addColorStop(0, rgba(hot, 0));
      grad.addColorStop(Math.max(0, inner - 0.01), rgba(hot, 0));
      grad.addColorStop(inner, rgba(hot, 1));
      grad.addColorStop(inner + 0.12, rgba(mid, 0.95));
      grad.addColorStop(inner + 0.4, rgba(deep, 0.6));
      grad.addColorStop(1, rgba(deep, 0));
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, R, 0, Math.PI * 2);
      g.fill();
      g.restore();
      beam(g, R);
    }

    // Lensed far side of the disk: a bright arc over the top, a thinner dim one under the bottom.
    const L = Math.max(8, core * LENS_OUT);
    lensSprite = makeCanvas(L * 2, L * 2);
    if (lensSprite) {
      const g = lensSprite.getContext('2d');
      g.translate(L, L);
      const inner = (core * 1.02) / L;
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, L);
      grad.addColorStop(0, rgba(hot, 0));
      grad.addColorStop(inner, rgba(hot, 0));
      grad.addColorStop(inner + 0.02, rgba(hot, 1));
      grad.addColorStop(inner + 0.16, rgba(mid, 0.8));
      grad.addColorStop(inner + 0.42, rgba(deep, 0.35));
      grad.addColorStop(1, rgba(deep, 0));
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, L, 0, Math.PI * 2);
      g.fill();
      // Strong at the top, weak at the bottom, faint at the sides where the real disk takes over.
      g.globalCompositeOperation = 'destination-in';
      const mask = g.createLinearGradient(0, -L, 0, L);
      mask.addColorStop(0, 'rgba(0,0,0,1)');
      mask.addColorStop(0.38, 'rgba(0,0,0,0.75)');
      mask.addColorStop(0.5, 'rgba(0,0,0,0.12)');
      mask.addColorStop(0.62, 'rgba(0,0,0,0.3)');
      mask.addColorStop(1, 'rgba(0,0,0,0.5)');
      g.fillStyle = mask;
      g.fillRect(-L, -L, L * 2, L * 2);
      g.globalCompositeOperation = 'source-over';
      beam(g, L);
    }

    // Bloom.
    const B = Math.max(8, core * 7);
    bloomSprite = makeCanvas(B * 2, B * 2);
    if (bloomSprite) {
      const g = bloomSprite.getContext('2d');
      const grad = g.createRadialGradient(B, B, core * 0.9, B, B, B);
      grad.addColorStop(0, rgba(mid, 0.4));
      grad.addColorStop(0.25, rgba(mid, 0.14));
      grad.addColorStop(0.6, rgba(deep, 0.04));
      grad.addColorStop(1, rgba(deep, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, B * 2, B * 2);
    }
  }

  function buildFar() {
    const canvas = makeCanvas(w, h);
    if (!canvas) return null;
    const g = canvas.getContext('2d');
    const rand = mulberry32(241941);
    const n = Math.min(260, Math.round((w * h) / 9000));
    for (let i = 0; i < n; i++) {
      g.globalAlpha = 0.2 + rand() * 0.5;
      g.fillStyle = palette.c4;
      g.fillRect(rand() * w, rand() * h, 1, 1);
    }
    return canvas;
  }

  function drawMatter(ctx, front) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, unit * 0.003);
    const hot = hexToRgb(palette.c3, [255, 241, 214]);
    const deep = hexToRgb(palette.c1, [255, 179, 92]);
    for (const m of matter) {
      const isFront = Math.sin(m.a) > 0;
      if (isFront !== front) continue;
      const trail = omegaOf(m.r) * 0.18;
      const x1 = Math.cos(m.a) * m.r;
      const y1 = Math.sin(m.a) * m.r * TILT;
      const x0 = Math.cos(m.a - trail) * m.r;
      const y0 = Math.sin(m.a - trail) * m.r * TILT;
      // Doppler beaming: the left (approaching) side is brighter and whiter.
      const beamK = 0.5 - 0.5 * Math.cos(m.a);
      const k = 0.2 + 0.8 * (1 - beamK);
      ctx.globalAlpha = Math.min(1, k * (0.45 + 0.55 * m.hot));
      ctx.strokeStyle = rgba(beamK < 0.5 ? hot : deep, 1);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBase(ctx, ringBrightness, withMatter) {
    if (far) ctx.drawImage(far, 0, 0);
    ctx.save();
    ctx.translate(cx + offX, cy + offY);
    // Bloom behind everything.
    if (bloomSprite) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(bloomSprite, -bloomSprite.width / 2, -bloomSprite.height / 2);
      if (glow > 0.02) {
        ctx.globalAlpha = Math.min(1, glow * 0.9);
        ctx.drawImage(bloomSprite, -bloomSprite.width / 2, -bloomSprite.height / 2);
      }
      ctx.restore();
    }
    // Back of the disk, then the lensed far side bent over the top and bottom.
    if (diskSprite) ctx.drawImage(diskSprite, -diskSprite.width / 2, -diskSprite.height / 2);
    if (withMatter) drawMatter(ctx, false);
    if (lensSprite) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(lensSprite, -lensSprite.width / 2, -lensSprite.height / 2);
      ctx.restore();
    }
    // Event horizon: pure black.
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(0, 0, core, 0, Math.PI * 2);
    ctx.fill();
    // Near side of the disk crosses in front of the hole (lower half of the ellipse).
    if (diskSprite) {
      const hh = diskSprite.height / 2;
      ctx.drawImage(diskSprite, 0, hh, diskSprite.width, hh * 0.5, -diskSprite.width / 2, 0, diskSprite.width, hh * 0.5);
    }
    if (withMatter) drawMatter(ctx, true);
    // Photon ring.
    ctx.save();
    ctx.globalAlpha = ringBrightness;
    ctx.shadowColor = palette.c1;
    ctx.shadowBlur = Math.max(4, unit * 0.025);
    ctx.strokeStyle = palette.c3;
    ctx.lineWidth = Math.max(1, unit * 0.0035);
    ctx.beginPath();
    ctx.arc(0, 0, core * 1.035, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  /** Apparent position of a star after light bending; also returns how strongly it is warped. */
  function project(s) {
    const lensR = core * 1.6;
    const bend = (lensR * lensR) / s.r;
    const rApp = s.r + bend;
    const ox = (parX * (s.z - 1) * 14) | 0;
    const oy = (parY * (s.z - 1) * 14) | 0;
    return {
      x: cx + Math.cos(s.a) * rApp + s.dx + ox,
      y: cy + Math.sin(s.a) * rApp + s.dy + oy,
      rApp,
      warp: Math.min(1, bend / core),
    };
  }

  return {
    init(width, height, count, pal) {
      w = width;
      h = height;
      cx = w / 2;
      cy = h / 2;
      unit = Math.min(w, h);
      core = unit * CORE_RATIO;
      palette = pal ?? DEFAULT_PALETTE;
      buildSprites();
      far = buildFar();
      stars = [];
      for (let i = 0; i < count; i++) stars.push(randomStar());
      matter = [];
      const m = Math.min(220, Math.round(count * 0.6) + 40);
      for (let i = 0; i < m; i++) matter.push(makeMatter());
    },
    setCount(n) {
      while (stars.length < n) stars.push(edgeStar());
      if (stars.length > n) stars.length = n;
      const m = Math.min(220, Math.round(n * 0.6) + 40);
      while (matter.length < m) matter.push(makeMatter());
      if (matter.length > m) matter.length = m;
    },
    step(dtMs, pointer) {
      const dt = dtMs / 1000;
      t += dt;
      // Parallax follows the pointer, or a slow drift when there is none.
      tx = pointer ? ((pointer.x - cx) / Math.max(1, w)) * 2 : Math.sin(t * 0.13) * 0.6;
      ty = pointer ? ((pointer.y - cy) / Math.max(1, h)) * 2 : Math.cos(t * 0.1) * 0.4;
      parX += (tx - parX) * Math.min(1, dt * 2);
      parY += (ty - parY) * Math.min(1, dt * 2);
      if (interactive) {
        // Gentle tilt/offset of the disk and lens towards the pointer; glow grows when it is close.
        const maxOff = core * 0.35;
        const wantX = pointer ? Math.max(-1, Math.min(1, (pointer.x - cx) / (w / 2))) * maxOff : 0;
        const wantY = pointer ? Math.max(-1, Math.min(1, (pointer.y - cy) / (h / 2))) * maxOff : 0;
        const k = Math.min(1, dt * 3);
        offX += (wantX - offX) * k;
        offY += (wantY - offY) * k;
        const near = pointer ? Math.max(0, 1 - Math.hypot(pointer.x - cx, pointer.y - cy) / (unit * 0.6)) : 0;
        glow += (near - glow) * k;
        if (pulse) {
          pulse.age += dt;
          if (pulse.age > 0.9) pulse = null;
        }
      }
      for (const m of matter) m.a += omegaOf(m.r) * dt;
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const rn = Math.max(0.05, s.r / unit);
        s.a += (K_ANGULAR / Math.pow(rn, 1.5)) * dt;
        s.r -= (C_RADIAL / Math.sqrt(rn)) * unit * dt * (1 + 2 / (1 + rn * 4));
        s.dx *= 0.94;
        s.dy *= 0.94;
        if (pointer) {
          const x = cx + Math.cos(s.a) * s.r + s.dx;
          const y = cy + Math.sin(s.a) * s.r + s.dy;
          const radius = pointerMode === 'deflect' ? 150 : 120;
          const imp = pointerImpulse(pointer, x, y, radius, 3, pointerMode === 'deflect' ? 1 : -1);
          if (imp) {
            s.dx += imp[0];
            s.dy += imp[1];
          }
        }
        if (pulse) {
          // Gravitational pulse: pull stars towards the click for 0.35 s, then release them outwards.
          const x = cx + Math.cos(s.a) * s.r + s.dx;
          const y = cy + Math.sin(s.a) * s.r + s.dy;
          const ox = pulse.x - x;
          const oy = pulse.y - y;
          const d = Math.hypot(ox, oy);
          const reach = unit * 0.55;
          if (d > 1 && d < reach) {
            const f = (1 - d / reach) * (pulse.age < 0.35 ? 4 : -2.5);
            s.dx += (ox / d) * f;
            s.dy += (oy / d) * f;
          }
        }
        if (s.r < RESPAWN_RATIO * unit) stars[i] = edgeStar();
      }
    },
    draw(ctx) {
      ctx.clearRect(0, 0, w, h);
      const ring = 0.8 + 0.2 * Math.sin((2 * Math.PI * t) / RING_PERIOD_S);
      // Stars first (behind the hole), additive.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = palette.c4;
      ctx.fillStyle = palette.c4;
      const warpR = core * 6;
      const fadeFrom = RESPAWN_RATIO * unit;
      for (const s of stars) {
        const p = project(s);
        // Dim towards the horizon.
        const dim = Math.min(1, Math.max(0.15, (s.r - fadeFrom) / Math.max(1, warpR - fadeFrom)));
        ctx.globalAlpha = s.alpha * (s.r < warpR ? 0.25 + 0.75 * dim : 1);
        if (s.r < warpR) {
          // Curved streak along the orbit; longer the closer it is.
          const len = Math.min(0.7, (unit * 0.06) / s.r + p.warp * 0.15);
          ctx.lineWidth = s.size * (1 - 0.4 * p.warp);
          ctx.beginPath();
          ctx.arc(cx + s.dx, cy + s.dy, p.rApp, s.a - len, s.a);
          ctx.stroke();
        } else {
          const len = 1 + (K_ANGULAR / Math.pow(s.r / unit, 1.5)) * 6;
          ctx.fillRect(p.x, p.y, s.size + len * 0.2, s.size);
        }
      }
      ctx.restore();
      drawBase(ctx, Math.min(1, ring + glow * 0.4), true);
      if (pulse) {
        const p = pulse.age / 0.9;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (1 - p) * 0.7;
        ctx.strokeStyle = palette.c3;
        ctx.lineWidth = Math.max(1, unit * 0.004) * (1 - p) + 1;
        ctx.beginPath();
        ctx.arc(pulse.x, pulse.y, unit * 0.04 + unit * 0.5 * p, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    },
    /** Click/press: short gravitational pulse at (x, y) in canvas coordinates. */
    pulse(x, y) {
      if (interactive) pulse = { x, y, age: 0 };
    },
    drawStatic(ctx) {
      ctx.clearRect(0, 0, w, h);
      const rand = mulberry32(7);
      ctx.save();
      ctx.fillStyle = palette.c4;
      for (let i = 0; i < Math.min(120, stars.length || 120); i++) {
        const s = randomStar(rand);
        ctx.globalAlpha = s.alpha;
        ctx.fillRect(cx + Math.cos(s.a) * s.r, cy + Math.sin(s.a) * s.r, s.size, s.size);
      }
      ctx.restore();
      drawBase(ctx, 0.9, false);
    },
    /** Exposed for tests. */
    get stars() {
      return stars;
    },
  };
}
