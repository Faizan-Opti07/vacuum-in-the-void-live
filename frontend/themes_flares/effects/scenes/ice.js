// Ice scene (Req 11.3): a continuous, three-layer snow shower with wind, sway, a few large crystal
// flakes, glittering sparkles and a thin snow drift along the bottom edge. Plain Canvas 2D, no React.
import { DEFAULT_PALETTE, makeCanvas, mulberry32, pointerImpulse } from './util.js';

export const SNOW_SIZE = [1, 6];
export const SNOW_DRIFT_PX = 15;
const SPARKLES = 36;
const SPRITE = 64;
const DRIFT_MAX_PX = 26;
const DRIFT_GROW_PX_PER_S = 0.4;

// Layers: far = small, slow, blurred; mid = crisp dots; near = big, fast, soft glow.
const LAYERS = [
  { share: 0.5, size: [1, 2.2], speed: [22, 40], alpha: 0.5, sway: 8, kind: 'soft' },
  { share: 0.34, size: [2, 3.6], speed: [45, 80], alpha: 0.75, sway: 14, kind: 'dot' },
  { share: 0.16, size: [3.6, 6], speed: [95, 150], alpha: 0.95, sway: 22, kind: 'glow' },
];
const CRYSTAL_SHARE = 0.03;

export function createIceScene() {
  let w = 0;
  let h = 0;
  let palette = DEFAULT_PALETTE;
  let t = 0;
  let flakes = [];
  let sparkles = [];
  let sprites = null; // { soft, dot }
  let wind = 0;

  function sprite(draw) {
    const canvas = makeCanvas(SPRITE, SPRITE);
    if (!canvas) return null;
    const g = canvas.getContext('2d');
    draw(g);
    return canvas;
  }
  function buildSprites() {
    const half = SPRITE / 2;
    const radial = (g, stops) => {
      const grad = g.createRadialGradient(half, half, 0, half, half, half);
      stops.forEach(([o, c]) => grad.addColorStop(o, c));
      g.fillStyle = grad;
      g.fillRect(0, 0, SPRITE, SPRITE);
    };
    return {
      soft: sprite((g) =>
        radial(g, [[0, 'rgba(255,255,255,0.9)'], [0.35, 'rgba(225,244,255,0.45)'], [1, 'rgba(186,230,253,0)']]),
      ),
      dot: sprite((g) =>
        radial(g, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.95)'], [0.6, 'rgba(235,248,255,0.3)'], [1, 'rgba(235,248,255,0)']]),
      ),
    };
  }

  const pickLayer = (rand) => {
    let r = rand();
    for (const l of LAYERS) {
      if (r < l.share) return l;
      r -= l.share;
    }
    return LAYERS[0];
  };

  const make = (rand, y) => {
    const layer = pickLayer(rand);
    const crystal = layer === LAYERS[2] && rand() < CRYSTAL_SHARE / LAYERS[2].share;
    const k = rand();
    const size = crystal ? 9 + rand() * 6 : layer.size[0] + k * (layer.size[1] - layer.size[0]);
    return {
      layer,
      crystal,
      x: rand() * w,
      y,
      size,
      speed: (layer.speed[0] + rand() * (layer.speed[1] - layer.speed[0])) * (crystal ? 0.55 : 1),
      depth: layer === LAYERS[0] ? 0.2 : layer === LAYERS[1] ? 0.55 : 1,
      phase: rand() * Math.PI * 2,
      freq: 0.35 + rand() * 0.9,
      sway: layer.sway * (0.6 + rand() * 0.8),
      rot: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * (crystal ? 1.4 : 0.3),
      alpha: layer.alpha * (0.7 + rand() * 0.3),
      dx: 0,
      dy: 0,
    };
  };
  // Respawn above the viewport, so snow keeps arriving from the top.
  const spawnY = (rand, f) => -f.size * 2 - rand() * 80;

  const position = (f, time) => [f.x + Math.sin(time * f.freq + f.phase) * f.sway + f.dx, f.y + f.dy];

  const makeSparkle = (rand) => ({
    x: rand() * w,
    y: rand() * h,
    r: 2 + rand() * 4,
    phase: rand() * Math.PI * 2,
    period: 1.6 + rand() * 2.4,
  });

  function drawCrystal(ctx, f, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(f.rot);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, f.size * 0.1);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const arm = f.size;
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      const c = Math.cos(a);
      const s = Math.sin(a);
      ctx.moveTo(-c * arm, -s * arm);
      ctx.lineTo(c * arm, s * arm);
      // Small branches on both ends of each arm.
      for (const sign of [-1, 1]) {
        const bx = c * arm * 0.6 * sign;
        const by = s * arm * 0.6 * sign;
        for (const side of [-0.6, 0.6]) {
          const ba = a + side;
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(ba) * arm * 0.3 * sign, by + Math.sin(ba) * arm * 0.3 * sign);
        }
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawFlake(ctx, f, x, y) {
    ctx.globalAlpha = f.alpha;
    if (f.crystal) {
      if (sprites?.soft) {
        const s = f.size * 3;
        ctx.drawImage(sprites.soft, x - s / 2, y - s / 2, s, s);
      }
      drawCrystal(ctx, f, x, y);
      return;
    }
    const kind = f.layer.kind;
    if (sprites?.soft && sprites?.dot) {
      const img = kind === 'dot' ? sprites.dot : sprites.soft;
      const s = f.size * (kind === 'soft' ? 3.4 : kind === 'glow' ? 3 : 1.8);
      ctx.drawImage(img, x - s / 2, y - s / 2, s, s);
    } else {
      ctx.fillStyle = palette.c1;
      ctx.beginPath();
      ctx.arc(x, y, f.size / 2 + 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSparkle(ctx, s, k) {
    const a = k * k;
    if (a < 0.02) return;
    ctx.globalAlpha = a;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(s.x - s.r * k, s.y);
    ctx.lineTo(s.x + s.r * k, s.y);
    ctx.moveTo(s.x, s.y - s.r * k);
    ctx.lineTo(s.x, s.y + s.r * k);
    ctx.stroke();
    if (sprites?.soft) ctx.drawImage(sprites.soft, s.x - s.r * 1.5, s.y - s.r * 1.5, s.r * 3, s.r * 3);
  }

  // Thin snow drift along the bottom edge; it grows slowly to DRIFT_MAX_PX.
  function drawDrift(ctx, height, time) {
    if (height < 1) return;
    ctx.globalAlpha = 0.85;
    const grad = ctx.createLinearGradient(0, h - height - 6, 0, h);
    grad.addColorStop(0, 'rgba(235,248,255,0)');
    grad.addColorStop(0.4, 'rgba(235,248,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0.95)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, h);
    const step = 24;
    for (let x = 0; x <= w + step; x += step) {
      const bump = Math.sin(x * 0.013 + 1) * 0.35 + Math.sin(x * 0.041 + time * 0.1) * 0.15 + 0.5;
      ctx.lineTo(x, h - height * (0.45 + bump * 0.7));
    }
    ctx.lineTo(w + step, h);
    ctx.closePath();
    ctx.fill();
  }

  return {
    init(width, height, count, pal) {
      w = width;
      h = height;
      palette = pal ?? DEFAULT_PALETTE;
      sprites = buildSprites();
      flakes = [];
      for (let i = 0; i < count; i++) flakes.push(make(Math.random, Math.random() * h));
      sparkles = [];
      for (let i = 0; i < SPARKLES; i++) sparkles.push(makeSparkle(Math.random));
    },
    setCount(n) {
      while (flakes.length < n) {
        const f = make(Math.random, 0);
        f.y = spawnY(Math.random, f);
        flakes.push(f);
      }
      if (flakes.length > n) flakes.length = n;
    },
    step(dtMs, pointer) {
      const dt = dtMs / 1000;
      t += dt;
      // Slowly changing gust shared by every flake; nearer flakes feel it more.
      wind = Math.sin(t * 0.21) * 22 + Math.sin(t * 0.07 + 1) * 12 + 8;
      for (const f of flakes) {
        f.y += f.speed * dt;
        f.x += wind * (0.25 + f.depth * 0.9) * dt;
        f.rot += f.spin * dt;
        f.dx *= 0.92;
        f.dy *= 0.92;
        if (pointer) {
          const [x, y] = position(f, t);
          const imp = pointerImpulse(pointer, x, y, 120, 4, 1);
          if (imp) {
            f.dx += imp[0];
            f.dy += imp[1];
          }
        }
        if (f.x > w + 30) f.x = -30;
        else if (f.x < -30) f.x = w + 30;
        if (f.y > h + f.size * 2) {
          f.y = spawnY(Math.random, f);
          f.x = Math.random() * w;
          f.dx = 0;
          f.dy = 0;
        }
      }
    },
    draw(ctx) {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        const [x, y] = position(f, t);
        drawFlake(ctx, f, x, y);
      }
      for (const s of sparkles) {
        drawSparkle(ctx, s, Math.max(0, Math.sin((2 * Math.PI * t) / s.period + s.phase)));
      }
      drawDrift(ctx, Math.min(DRIFT_MAX_PX, 4 + t * DRIFT_GROW_PX_PER_S), t);
      ctx.globalAlpha = 1;
    },
    drawStatic(ctx) {
      ctx.clearRect(0, 0, w, h);
      if (!sprites) sprites = buildSprites();
      const rand = mulberry32(11);
      const n = Math.min(200, Math.max(60, flakes.length));
      for (let i = 0; i < n; i++) {
        const f = make(rand, rand() * h);
        drawFlake(ctx, f, f.x, f.y);
      }
      for (let i = 0; i < 12; i++) drawSparkle(ctx, makeSparkle(rand), 0.8);
      drawDrift(ctx, 14, 0);
      ctx.globalAlpha = 1;
    },
    get flakes() {
      return flakes;
    },
  };
}
