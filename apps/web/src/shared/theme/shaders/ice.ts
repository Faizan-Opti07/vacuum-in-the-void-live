/*
 * A frozen mountain lake on a clear night. The land is worked out as real terrain, by following a
 * line of sight from every pixel until it meets the ground. That is slow, so it is drawn once and
 * kept; `iceAirShader` moves in front of it.
 */
export const iceLandShader = /* glsl */ `
const vec3 MOON = vec3(.46, .42, -.36); // direction of the moonlight, from the front right
const float LAKE = 0.;
const vec3 MIST = vec3(.50, .64, .79); // cold air lying along the shore

float shoreAt(float x) { return 3.3 + .9 * sin(x * .55 + .6) + .5 * sin(x * 1.7); }
/** Height of the ground. Slopes wear away detail, as water and ice do, so ridges stay sharp and valleys smooth. */
float ground(vec2 p, int octaves) {
  float sum = 0., part = 1.;
  vec2 slope = vec2(0.);
  vec2 q = p * .36 + vec2(47.0588, 16.4706); // the piece of land in view
  for (int i = 0; i < 9; i++) {
    if (i >= octaves) break;
    vec2 cell = floor(q), f = q - cell;
    vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.), du = 30. * f * f * (f * (f - 2.) + 1.);
    vec4 at = texture2D(grain, (cell + .5) / 256.);
    float k1 = at.g - at.r, k2 = at.b - at.r, k3 = at.r - at.g - at.b + at.a;
    slope += du * vec2(k1 + k3 * u.y, k2 + k3 * u.x);
    sum += part * (at.r + k1 * u.x + k2 * u.y + k3 * u.x * u.y) / (1. + dot(slope, slope));
    part *= .5;
    q = mat2(1.6, 1.2, -1.2, 1.6) * q;
  }
  // The lake lies in front; behind it the land climbs to the peaks.
  float shore = shoreAt(p.x);
  float rise = smoothstep(shore, shore + 6.5, p.y);
  return -.22 + smoothstep(shore - .5, shore + .7, p.y) * .26 + sum * rise * (2.75 + .5 * sin(p.x * .4 + 2.2));
}
vec3 facing(vec2 p, float far) {
  float e = .0022 * far + .002;
  return normalize(vec3(ground(p - vec2(e, 0.), 9) - ground(p + vec2(e, 0.), 9), 2. * e, ground(p - vec2(0., e), 9) - ground(p + vec2(0., e), 9)));
}
vec3 sky(vec3 ray) {
  vec3 color = mix(vec3(.155, .30, .43), vec3(.020, .055, .125), smoothstep(-.02, .52, ray.y));
  float glow = max(0., dot(ray, normalize(vec3(.34, .13, .93))));
  return color + vec3(.15, .17, .16) * pow(glow, 7.);
}
/** How far along the ray the land is, or -1. */
float reachLand(vec3 from, vec3 ray, float start, float most) {
  float t = start, last = start, gap = 0., before = 0.;
  for (int i = 0; i < 110; i++) {
    vec3 p = from + ray * t;
    gap = p.y - ground(p.xz, 5);
    if (gap < .0012 * t) return mix(last, t, clamp(before / max(1e-4, before - gap), 0., 1.));
    if (t > most || p.y > 3.4 && ray.y > 0.) return -1.;
    before = gap; last = t;
    t += max(.016, gap * .42) + .0025 * t;
  }
  return -1.;
}
vec3 landColor(vec3 p, float far) {
  vec3 light = normalize(MOON);
  vec3 up = facing(p.xz, far);
  // Snow lies where it is not too steep; bare rock shows on the cliffs.
  float rough = fbm(p.xz * 9. + p.y * 5.);
  float snow = smoothstep(.50, .74, up.y + (rough - .5) * .42 + .05 * p.y);
  float grainy = fbm(vec2(p.x * 26. + p.z * 11., p.y * 44.));
  vec3 rock = mix(vec3(.055, .065, .085), vec3(.17, .175, .19), grainy);
  vec3 body = mix(rock, vec3(.80, .88, .97), snow);
  float shade = 1., t = .03;
  for (int i = 0; i < 22; i++) {
    vec3 s = p + light * t;
    float gap = s.y - ground(s.xz, 5);
    shade = min(shade, 9. * gap / t);
    if (shade < 0. || s.y > 3.2) break;
    t += clamp(gap * .7, .03, .4);
  }
  shade = clamp(shade, 0., 1.);
  float direct = max(0., dot(up, light)) * shade;
  float open = .5 + .5 * up.y;
  vec3 color = body * (vec3(1.02, 1.06, 1.08) * direct * 1.05 + vec3(.085, .15, .25) * open + vec3(.03, .05, .08));
  // Cold air takes the colour out of what is far away.
  float air = 1. - exp(-pow(far * .068, 1.9));
  return mix(color, sky(vec3(.0, .02, 1.)) * .95, air * .85);
}

void main() {
  float wide = size.x / size.y;
  vec2 q = (gl_FragCoord.xy - .5 * size) / size.y;
  vec3 eye = vec3(.4, .62, -2.6);
  // A narrow screen looks a little closer, so that the peaks stay large.
  vec3 ray = normalize(vec3(q.x + (wide < 1. ? .18 : 0.), q.y + .085, wide < 1. ? 1.35 : 1.18));
  vec3 color = sky(ray);
  float cover = 0.;
  float lake = ray.y < 0. ? (LAKE - eye.y) / ray.y : 1e3;
  float far = reachLand(eye, ray, 2.6, 24.);
  if (far > 0. && far < lake) {
    vec3 p = eye + ray * far;
    float edge = p.z - shoreAt(p.x);
    color = mix(landColor(p, far), MIST, .6 * exp(-edge * edge * 1.3));
    cover = 1.;
  } else if (lake < 40.) {
    vec3 p = eye + ray * lake;
    cover = 1.;
    vec2 g = p.xz;
    // Clear blue ice with drifts of snow blown over it
    float drift = fbm(vec2(g.x * .55 - g.y * .18, g.y * 1.25) + fbm(g * 1.4) * .8 + 4.);
    float snow = smoothstep(.55, .70, drift + .10 * fbm(g * 9.) - .03) * .94;
    snow = max(snow, smoothstep(-1.1, -.15, g.y - shoreAt(g.x) + .5 * (fbm(g * 3.) - .5)));
    vec3 wave = normalize(vec3((fbm(g * 7.) - .5) * .035, 1., (fbm(g * 7. + 9.) - .5) * .035));
    vec3 back = reflect(ray, wave);
    float hit = reachLand(p + vec3(0., .01, 0.), back, .5, 20.);
    vec3 mirror = hit > 0. ? landColor(p + back * hit, hit + lake) : sky(back);
    float slant = .10 + .90 * pow(1. - max(0., -ray.y), 5.);
    float deep = fbm(g * 1.1 + 20.);
    vec3 ice = mix(vec3(.012, .055, .095), vec3(.045, .17, .235), deep);
    // Cracks: long thin lines, with smaller ones branching off
    float fade = exp(-lake * .10);
    vec2 bent = g + .32 * vec2(fbm(g * 1.3), fbm(g * 1.3 + 7.));
    float crack = smoothstep(.030 + .012 * lake * .3, 0., abs(noise(bent * 1.05) - .5)) + .55 * smoothstep(.030, 0., abs(noise(bent * 2.7 + 5.) - .5)) * smoothstep(.45, .6, noise(g * .8 + 3.));
    float bubbles = smoothstep(.78, .95, noise(g * 34.)) * smoothstep(.55, .75, noise(g * 2.3 + 2.));
    ice += vec3(.30, .46, .54) * (crack * .62 + bubbles * .2) * fade;
    color = mix(ice, mirror, clamp(slant * 1.25 + .06, 0., .9) * (1. - .7 * clamp(crack, 0., 1.) * fade));
    vec3 light = normalize(MOON);
    vec3 crust = vec3(.80, .88, .97) * (vec3(.52, .56, .60) * (light.y + (fbm(g * vec2(5., 16.)) - .5) * .9) + vec3(.10, .16, .25));
    color = mix(color, crust, snow * .96);
    float edge = p.z - shoreAt(p.x);
    color = mix(color, MIST, .6 * exp(-edge * edge * 1.3));
  }
  gl_FragColor = vec4(smoothShades(pow(color, vec3(.94))) * cover, cover);
}
`

/** Sky behind the land: moon, thin cloud and the glow over the horizon. */
export const iceSkyShader = /* glsl */ `
void main() {
  vec2 q = gl_FragCoord.xy / size.y;
  float wide = size.x / size.y;
  vec3 color = mix(vec3(.155, .30, .43), vec3(.020, .055, .125), smoothstep(.40, .98, q.y));
  color += vec3(.15, .17, .16) * exp(-pow((q.x - wide * .70) * 1.7, 2.) - pow((q.y - .5) * 5., 2.)) * .8;
  vec2 at = vec2(wide * .84, .83);
  float far = length(q - at);
  float bright = wide < 1. ? .3 : 1.;
  color += vec3(.60, .74, .90) * (exp(-far * 16.) * .30 + exp(-far * 3.6) * .10) * bright;
  vec2 drift = vec2(q.x * 1.1 - time * .004, q.y * 4.4);
  float cloud = fbm(drift + fbm(drift * .9 + 3.) * 1.1);
  vec4 face = moon((q - at) / .034);
  color = mix(color, face.rgb * vec3(.95, .98, 1.02), face.a * bright);
  color = mix(color, vec3(.22, .34, .46) + .36 * exp(-far * 5.) * bright, smoothstep(.50, .84, cloud) * .55);
  float stars = 1. - smoothstep(.35, .7, cloud);
  gl_FragColor = vec4(smoothShades(color), 1.) * (.92 + .08 * (1. - stars * smoothstep(.5, .8, q.y)));
}
`

/** Powder snow that the wind lifts off the ridges and drags over the ice. */
export const iceAirShader = /* glsl */ `
void main() {
  vec2 q = gl_FragCoord.xy / size.y;
  float over = fbm(vec2(q.x * 1.6 - time * .055, q.y * 5. + .4 * fbm(vec2(q.x * 2. - time * .03, 4.))));
  float band = exp(-pow((q.y - .43) * 9., 2.));
  float mist = smoothstep(.42, .80, over) * band * .42;
  float low = fbm(vec2(q.x * 2.6 - time * .26, q.y * 30.));
  float streak = smoothstep(.55, .88, low) * smoothstep(.36, .05, q.y) * .34;
  float cover = clamp(mist + streak, 0., .7);
  gl_FragColor = vec4(vec3(.62, .75, .88) * cover, cover);
}
`
