/** The random picture behind `noise`: 256 by 256 cells, four corners each. */
let grain: Uint8Array | null = null
export function grainPixels() {
  if (grain) return grain
  const part = (value: number) => value - Math.floor(value)
  const hash = (x: number, y: number) => {
    const a = part((x % 256) * 0.1031)
    const b = part((y % 256) * 0.1031)
    const push = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33)
    return part((a + push + b + push) * (a + push)) * 255
  }
  const pixels = new Uint8Array(256 * 256 * 4)
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) pixels.set([hash(x, y), hash(x + 1, y), hash(x, y + 1), hash(x + 1, y + 1)], (y * 256 + x) * 4)
  return grain = pixels
}

/** Put in front of every shader: its inputs, noise, and shapes that several landscapes share. */
export const common = /* glsl */ `
precision highp float;
uniform vec2 size;   // picture size in pixels
uniform float time;  // seconds
uniform vec3 c1, c2, c3, c4;
uniform vec2 lean;   // where the pointer is, -1 to 1
uniform vec3 spot;   // x, y and radius of the main object, in page heights
uniform float power; // 0 to 1, strength of a burst
uniform sampler2D grain;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// The random numbers come from a small picture, which is far quicker than working them out.
// Each pixel holds the numbers of its cell's four corners.
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  vec4 at = texture2D(grain, (i + .5) / 256.);
  vec2 row = mix(at.rb, at.ga, f.x);
  return mix(row.x, row.y, f.y);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = p - i;
  f = f * f * (3. - 2. * f);
  vec4 low = texture2D(grain, (i.xy + vec2(37., 17.) * i.z + .5) / 256.);
  vec4 high = texture2D(grain, (i.xy + vec2(37., 17.) * (i.z + 1.) + .5) / 256.);
  vec4 at = mix(low, high, f.z);
  vec2 row = mix(at.rb, at.ga, f.x);
  return mix(row.x, row.y, f.y);
}
const mat2 TURN = mat2(1.6, 1.2, -1.2, 1.6);
float fbm(vec2 p) {
  float sum = 0., part = .5;
  for (int i = 0; i < 5; i++) { sum += part * noise(p); p = TURN * p + 7.3; part *= .5; }
  return sum;
}
float fbm(vec3 p) {
  float sum = 0., part = .5;
  for (int i = 0; i < 4; i++) { sum += part * noise(p); p = p.yzx * 2.03 + 5.1; part *= .5; }
  return sum;
}
/** Sharp crests, for mountains and frost. */
float ridges(vec2 p) {
  float sum = 0., part = .5;
  for (int i = 0; i < 5; i++) { float n = 1. - abs(noise(p) * 2. - 1.); sum += part * n * n; p = TURN * p + 3.7; part *= .5; }
  return sum;
}
/** Hides the steps between dark shades. */
vec3 smoothShades(vec3 color) { return color + (hash(gl_FragCoord.xy + fract(time)) - .5) / 200.; }

/** A full moon at the origin with radius 1: rgb, and how much it covers. */
vec4 moon(vec2 p) {
  float d = length(p);
  float cover = smoothstep(1.015, .985, d);
  if (cover == 0.) return vec4(0.);
  vec2 onBall = p / (.55 + .45 * sqrt(max(0., 1. - d * d)));
  float seas = smoothstep(.42, .66, fbm(onBall * 1.7 + 3.1));
  float craters = fbm(onBall * 7. + 1.7);
  float shade = .98 - .34 * seas - .2 * (craters - .5) - .16 * d * d * d;
  return vec4(vec3(1., .965, .91) * shade, cover);
}

/** One row of fir trees standing on y = 0: how much a tree covers this point, and its snow. */
vec2 firs(vec2 p, float wide, float tall, float seed) {
  vec2 best = vec2(0.);
  float cell = floor(p.x / wide);
  for (int i = -1; i <= 1; i++) {
    float id = cell + float(i);
    float luck = hash(vec2(id, seed));
    float high = tall * (.38 + .62 * luck * luck);
    float x = abs(p.x - (id + .5 + (hash(vec2(id, seed + 9.)) - .5) * .7) * wide);
    float up = p.y / high;
    if (up > 1. || up < 0.) continue;
    // Boughs hang down unevenly, longer towards the ground
    float rough = noise(vec2(p.x * 9., p.y * 6.) / wide * .55 + luck * 40.);
    float tier = fract(pow(1. - up, .8) * (9. + 5. * luck) + rough * .9 + x / wide * 1.3);
    float edge = high * .21 * pow(1. - up, .85) * (.5 + .55 * tier) * (.68 + .64 * noise(vec2(p.x * 3., p.y * 16.) / wide + luck * 9.));
    float cover = smoothstep(edge, edge * .6, x);
    float snow = smoothstep(.42, .8, noise(vec2(p.x * 7., p.y * 11.) / wide + luck * 20.)) * (1. - .55 * tier);
    if (cover > best.x) best = vec2(cover, snow * (.35 + .65 * luck));
  }
  return best;
}
`
