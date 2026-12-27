/* Paints Mano the kitten as a real solid on the graphics card, so he can be seen from every side. */
import { JOINTS, type KittenBody, type Vec3 } from './kittenPose'

/** The picture in units, and how much of it is below the ground line in the middle. */
const VIEW = { width: 64, height: 54, floor: 8 }
/** Page pixels per unit. */
export const UNIT = 1.35
export const WIDTH = VIEW.width * UNIT
export const HEIGHT = VIEW.height * UNIT
export const FLOOR = VIEW.floor * UNIT
/** You look down on him a little. */
const DOWN = 0.26

const VERTEX = 'attribute vec2 corner; void main() { gl_Position = vec4(corner, 0., 1.); }'
const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform vec3 j[${JOINTS}];
uniform float heading;
uniform vec2 head; // turn, nod
uniform float eyes;
uniform vec4 whisker[6];
uniform float whiskerSide[6];

const vec3 GINGER = vec3(.93, .56, .25), STRIPE = vec3(.60, .29, .11), CREAM = vec3(1., .94, .84);

float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float egg(vec3 p, vec3 r) { float a = length(p / r); return a * (a - 1.) / max(length(p / (r * r)), 1e-4); }
float bone(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 ab = b - a; float h = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0., 1.); return length(p - a - ab * h) - mix(ra, rb, h); }
float blend(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }

vec3 toHead(vec3 p) {
  p -= j[2];
  float c = cos(head.x), s = sin(head.x); p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
  c = cos(head.y); s = sin(head.y); return vec3(c * p.x + s * p.y, c * p.y - s * p.x, p.z);
}
float body(vec3 p) {
  float d = blend(length(p - j[0]) - 5.6, length(p - j[1]) - 5.3, 1.5);
  d = blend(d, bone(p, j[0], j[1], 5., 5.), 3.);
  return blend(d, bone(p, j[1], j[2], 4.2, 3.6), 3.);
}
float legs(vec3 p) {
  float d = 1e3;
  vec3 hip = j[0], chest = j[1];
  for (int i = 0; i < 4; i++) {
    float hind = i < 2 ? 1. : 0., side = (i == 0 || i == 2) ? 1. : -1.;
    vec3 top = hind > .5 ? hip + vec3(0., -1., 2.8 * side) : chest + vec3(.6, -1.5, 2.6 * side);
    d = min(d, blend(bone(p, top, j[3 + i], mix(2.6, 3.7, hind), mix(1.9, 2.3, hind)), bone(p, j[3 + i], j[7 + i], mix(1.9, 2.1, hind), 1.5), 1.));
    d = min(d, egg(p - j[7 + i] - vec3(.9, 0., 0.), vec3(2.5, 1.5, 1.9)));
  }
  return d;
}
float tail(vec3 p) {
  float d = 1e3;
  for (int i = 0; i < 6; i++) d = min(d, bone(p, j[11 + i], j[12 + i], 1.75 - float(i) * .08, 1.67 - float(i) * .08));
  return d;
}
float ears(vec3 q) { q.z = abs(q.z); q.x = q.x * 1.7 + .6; return bone(q, vec3(0., 4.2, 4.2), vec3(-1.2, 10.6, 5.9), 3.1, .45) * .62; }
float skull(vec3 q) {
  float d = egg(q, vec3(7.2, 6.7, 7.7));
  d = blend(d, egg(vec3(q.x - 1.5, q.y + 2.6, abs(q.z) - 4.2), vec3(4.4, 3.4, 3.6)), 1.6);
  return blend(d, egg(q - vec3(5.9, -2.5, 0.), vec3(2.9, 2.2, 3.3)), 1.);
}
float cat(vec3 p) {
  vec3 q = toHead(p);
  float d = blend(body(p), legs(p), 1.6);
  d = min(d, tail(p));
  return min(d, min(skull(q), ears(q)));
}
float band(float x, float width) { return 1. - smoothstep(width * .6, width, abs(x)); }

vec3 paint(vec3 p, vec3 n, out float shine, out float flatness) {
  shine = 0.; flatness = 0.;
  vec3 q = toHead(p);
  float dHead = skull(q), dEar = ears(q), dTail = tail(p), dLeg = legs(p), dBody = body(p);
  float rough = noise(p * .9) - .5;
  vec3 color;
  if (min(dHead, dEar) < min(dTail, min(dLeg, dBody))) {
    float z = abs(q.z);
    color = GINGER;
    if (dEar < dHead) return mix(color * .92, vec3(.98, .68, .62), smoothstep(.0, .5, q.x + .15) * band(z - 4.7 - (q.y - 5.) * .22, 2.1) * smoothstep(10., 7.5, q.y));
    // The M on his forehead and the stripes on his cheeks, as every tabby has them
    float brow = smoothstep(2.4, 3.4, q.y) * smoothstep(-5., -1., q.x);
    color = mix(color, STRIPE, brow * max(band(z, .55), band(z - 2.4 - (q.y - 4.) * .12, .6)) * .85);
    color = mix(color, STRIPE, smoothstep(4.6, 5.8, z) * max(band(q.y + .2 + (z - 6.) * .3, .5), band(q.y + 2.4 + (z - 6.) * .3, .5)) * .8);
    color = mix(color, STRIPE, smoothstep(-2., -4., q.x) * smoothstep(.1, .5, sin(q.y * 1.5 + rough)) * .6);
    color = mix(color, CREAM, smoothstep(.5, -.5, q.y + 1.7 + z * .16 + rough * .8 - smoothstep(4.5, 6.5, q.x) * band(z, 3.4) * 1.) * smoothstep(-2., 1., q.x));
    if (q.x > 2.) {
      vec2 e = vec2(z - 3.4, q.y - .9);
      if (eyes < .5) {
        float r = length(e / vec2(2.05, 2.25));
        if (r < 1.) {
          color = mix(vec3(.80, .93, .42), vec3(.30, .60, .24), smoothstep(-.7, .8, e.y / 2.2));
          color = mix(color, vec3(.05, .03, .03), 1. - smoothstep(.85, 1.1, length(e / vec2(1.05, 1.65))));
          color = mix(color, vec3(.30, .15, .08), smoothstep(.80, .92, r));
          vec2 g = vec2(q.z - 3.4 * sign(q.z) + .5, e.y - .85);
          color = mix(color, vec3(1.), 1. - smoothstep(.45, .75, length(g)));
          color = mix(color, vec3(1.), (1. - smoothstep(.2, .42, length(vec2(g.x - 1.1, g.y + 1.9)))) * .8);
          flatness = 1.;
        }
      } else {
        float bow = eyes > 1.5 ? .55 - e.x * e.x * .42 : -.75 + e.x * e.x * .3;
        color = mix(color, vec3(.30, .14, .07), band(e.y - bow, .55) * step(abs(e.x), 1.9));
      }
      vec2 m = vec2(z, q.y + 1.35);
      color = mix(color, vec3(.45, .22, .17), max(band(m.x, .3) * step(-2.1, m.y) * step(m.y, 0.), band(m.y + 2.1 - abs(sin(m.x * 1.7)) * .5 + .3, .35) * step(m.x, 1.8)) * step(5., q.x) * .85);
      float nose = 1. - smoothstep(.75, 1.05, length(vec2(m.x / (1.15 + m.y * .5), m.y / .75)));
      color = mix(color, vec3(.93, .47, .47), nose * step(5., q.x)); shine = nose * .5;
    }
    return color;
  }
  if (dTail < min(dLeg, dBody)) {
    float along = 0., best = 1e3;
    for (int i = 0; i < 6; i++) { vec3 ab = j[12 + i] - j[11 + i]; float h = clamp(dot(p - j[11 + i], ab) / dot(ab, ab), 0., 1.), d = length(p - j[11 + i] - ab * h); if (d < best) { best = d; along = float(i) + h; } }
    return mix(mix(GINGER, STRIPE, smoothstep(.1, .5, sin(along * 4.6)) * .85), CREAM, smoothstep(4.9, 5.2, along + rough * .5));
  }
  // Body: stripes from the back down, cream below and on the chest
  vec3 axis = j[1] - j[0]; float len = length(axis); axis /= len;
  vec3 above = vec3(-axis.y, axis.x, 0.);
  float t = dot(p - j[0], axis), v = dot(p - mix(j[0], j[1], clamp(t / len, 0., 1.)), above) / 5.4;
  color = mix(GINGER, STRIPE, smoothstep(.15, .6, sin(t * 1.25 + rough * 1.6)) * smoothstep(-.35, .35, v) * .8);
  color = mix(color, STRIPE, band(p.z, .8) * smoothstep(.6, .9, v) * .7);
  color = mix(color, CREAM, smoothstep(-.3, -.6, v + rough * .3));
  color = mix(color, CREAM, smoothstep(1., 3.4, t - len + rough) * smoothstep(1., .2, v));
  if (dLeg < dBody + .3) {
    float foot = 1e3;
    for (int i = 0; i < 4; i++) foot = min(foot, length(p - j[7 + i]));
    vec3 leg = mix(GINGER, STRIPE, smoothstep(.35, .7, sin(foot * 1.5 + rough)) * .55);
    color = mix(color, mix(CREAM, leg, smoothstep(3.6, 4.6, foot + rough)), smoothstep(.3, -.3, dLeg - dBody));
  }
  return color;
}

void main() {
  vec2 s = vec2((gl_FragCoord.x / size.x - .5) * ${VIEW.width}., gl_FragCoord.y / size.y * ${VIEW.height}. - ${VIEW.floor}.);
  float cd = cos(${DOWN}), sd = sin(${DOWN}), ch = cos(heading), sh = sin(heading);
  // From the page into the kitten's own space, where he always looks along x
  vec3 toEye = vec3(sh * cd, sd, ch * cd), from = vec3(ch * s.x - sh * s.y * sd, s.y * cd, -sh * s.x - ch * s.y * sd);
  from = vec3(ch * s.x + sh * (-s.y * sd), s.y * cd, -sh * s.x + ch * (-s.y * sd)) + toEye * 40.;
  float t = 0., near = 1e3, at = 0.;
  bool hit = false;
  for (int i = 0; i < 64; i++) {
    float d = cat(from - toEye * t);
    if (d < near) { near = d; at = t; }
    if (d < .05) { hit = true; break; }
    t += d * .92;
    if (t > 84.) break;
  }
  vec4 result = vec4(0.);
  vec3 p = from - toEye * at;
  float hair = noise(p * vec3(2.2, 2.2, 2.2));
  // The tips of his fur stand out over the edge.
  float cover = hit ? 1. : 1. - smoothstep(.1, .95, near + hair * .55);
  if (cover > .01) {
    vec2 h = vec2(.12, 0.);
    vec3 n = normalize(vec3(cat(p + h.xyy) - cat(p - h.xyy), cat(p + h.yxy) - cat(p - h.yxy), cat(p + h.yyx) - cat(p - h.yyx)));
    float shine, flatness;
    vec3 color = paint(p, n, shine, flatness);
    vec3 strands = vec3(noise(p * vec3(1.1, 3.4, 3.4)), noise(p * vec3(3.4, 1.3, 3.4) + 9.), noise(p * vec3(3.2, 3.2, 1.3) + 17.)) - .5;
    n = normalize(n + strands * .55 * (1. - flatness));
    color *= 1. + (strands.x + strands.y) * .32 * (1. - flatness);
    vec3 sun = normalize(vec3(-.42, .80, .62)); sun = vec3(ch * sun.x + sh * sun.z, sun.y, ch * sun.z - sh * sun.x);
    float light = .5 + .5 * dot(n, sun), open = clamp(cat(p + n * 1.8) / 1.8, 0., 1.);
    vec3 lit = color * mix(vec3(.40, .33, .42), vec3(1.16, 1.10, 1.02), light * light * (.5 + .5 * open) + light * .12);
    lit += vec3(1., .86, .66) * pow(1. - max(dot(n, toEye), 0.), 3.) * .22 * open;
    lit += pow(max(dot(n, normalize(sun + toEye)), 0.), 24.) * shine;
    result = vec4(mix(lit, color, flatness * .75), 1.) * cover;
  }
  for (int i = 0; i < 6; i++) {
    vec2 a = whisker[i].xy, ab = whisker[i].zw - a;
    float k = clamp(dot(s - a, ab) / max(dot(ab, ab), 1e-4), 0., 1.);
    float w = (1. - smoothstep(.08, .34, length(s - a - ab * k))) * whiskerSide[i] * (1. - k * .6) * .75;
    result = mix(result, vec4(1.), w);
  }
  gl_FragColor = result;
}`

/** A point next to his nose, and where that whisker ends. */
const WHISKERS: Array<[Vec3, Vec3]> = [-1, 1].flatMap(side => [0.9, -0.1, -1.1].map((dy): [Vec3, Vec3] => [[7, -2.3 + dy * 0.4, 2.3 * side], [6.2, -2 + dy * 2.2, 11.5 * side]]))

export function createKittenPicture(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
  let places: Record<string, WebGLUniformLocation | null> | null = null

  function build() {
    places = null
    if (!gl) return
    const program = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)
      if (!shader) return
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.warn('Kitten shader failed:', ...(gl.getAttachedShaders(program) ?? []).map(shader => gl.getShaderInfoLog(shader)))
      return
    }
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const corner = gl.getAttribLocation(program, 'corner')
    gl.enableVertexAttribArray(corner)
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
    places = Object.fromEntries(['size', 'j', 'heading', 'head', 'eyes', 'whisker', 'whiskerSide'].map(name => [name, gl.getUniformLocation(program, name)]))
  }
  const lost = (event: Event) => { event.preventDefault(); places = null }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', build)
  build()

  return {
    /** `fine` below 1 draws fewer pixels, for a slow graphics card. */
    draw({ joints, turn, nod, eyes }: KittenBody, heading: number, fine = 1) {
      if (!gl || !places) return
      // Twice as fine as the screen, which makes his edges smooth.
      const scale = Math.min(4, (window.devicePixelRatio || 1) * 2) * fine
      const width = Math.round(WIDTH * scale)
      if (canvas.width !== width) { canvas.width = width; canvas.height = Math.round(HEIGHT * scale) }

      const [hx, hy, hz] = joints[2]
      const fromHead = ([x, y, z]: Vec3): [number, number] => {
        const flat = x * Math.cos(nod) - y * Math.sin(nod)
        const up = x * Math.sin(nod) + y * Math.cos(nod)
        const mx = hx + flat * Math.cos(turn) - z * Math.sin(turn)
        const mz = hz + flat * Math.sin(turn) + z * Math.cos(turn)
        const depth = mx * Math.sin(heading) + mz * Math.cos(heading)
        return [mx * Math.cos(heading) - mz * Math.sin(heading), (hy + up) * Math.cos(DOWN) - depth * Math.sin(DOWN)]
      }
      const facing = heading + turn
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(places.size, canvas.width, canvas.height)
      gl.uniform3fv(places.j, joints.flat())
      gl.uniform1f(places.heading, heading)
      gl.uniform2f(places.head, turn, nod)
      gl.uniform1f(places.eyes, eyes)
      gl.uniform4fv(places.whisker, WHISKERS.flatMap(([a, b]) => [...fromHead(a), ...fromHead(b)]))
      gl.uniform1fv(places.whiskerSide, WHISKERS.map(([a]) => Math.max(0, Math.min(1, (Math.sin(facing) + Math.sign(a[2]) * Math.cos(facing) * 0.75 + 0.15) * 4))))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', build)
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
