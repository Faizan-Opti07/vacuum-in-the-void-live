/** Northern lights: tall curtains of glowing air above dark mountains and a still lake. */
export const auroraShader = /* glsl */ `
const float SHORE = .2;

/** Brightness of the curtains above one spot of the ground. */
float curtain(vec2 p) {
  p += vec2(time * .014, time * -.006);
  vec2 bend = vec2(noise(p * .55 + time * .021), noise(p * .5 + 17. - time * .017)) * 2.6 - 1.3;
  vec2 b = p + bend;
  float fold = 1. - abs(noise(vec2(b.x * .42, b.y * .95)) * 2. - 1.);
  float sheet = pow(fold, 9.) + .10 * pow(fold, 2.5);
  // Fine rays standing in the sheet, travelling along it
  float rays = .45 + .85 * noise(vec2(b.x * 6.5 + time * .16, b.y * 1.2)) * noise(vec2(b.x * 15. - time * .1, 3.)) * 1.9;
  return sheet * rays * smoothstep(.12, .5, noise(p * .33 + 5. + time * .012));
}

vec3 lights(vec2 q, float wide) {
  vec3 ray = normalize(vec3((q.x - wide * .5) * 1.15, q.y * .92 + .16, 1.));
  vec3 sum = vec3(0.);
  float shift = hash(gl_FragCoord.xy) * .9; // Hides the steps between the slices.
  for (int i = 0; i < 30; i++) {
    float k = (float(i) + shift) / 30.;
    float high = 1. + k * k * 2.1;
    vec2 at = ray.xz / ray.y * high;
    float glow = curtain(at) * exp(-k * 2.5) * smoothstep(0., .05, k);
    // Oxygen glows green low down; higher up it turns violet and pink.
    vec3 tint = mix(c1, c2, smoothstep(.04, .22, k));
    tint = mix(tint, c3, smoothstep(.18, .48, k));
    tint = mix(tint, c4, smoothstep(.45, .85, k));
    sum += tint * tint * glow;
  }
  return sum * .62 * smoothstep(.0, .1, ray.y - .13) * exp(-max(0., length(ray.xz / ray.y) - 2.) * .12);
}

vec4 view(vec2 q) {
  float wide = size.x / size.y;
  vec3 glow = lights(q, wide);
  vec3 sky = mix(vec3(.030, .10, .13), vec3(.008, .02, .055), smoothstep(0., .6, q.y));
  vec3 color = sky + glow;
  float clear = 1. - min(1., dot(glow, vec3(.5)) + .1);
  float edge = 1.8 / size.y;
  float top = .035 + .17 * ridges(vec2(q.x * .95 + 4.6, 2.)) + .006 * noise(vec2(q.x * 60., 1.));
  float cover = smoothstep(top + edge, top - edge, q.y);
  if (cover > 0.) {
    vec2 p = vec2(q.x * 5.5, q.y * 11.);
    float light = clamp(.4 + (ridges(p) - ridges(p + vec2(.07, .16))) * 3., 0., 1.);
    vec3 land = mix(vec3(.010, .024, .036), vec3(.085, .19, .21), light * light);
    land = mix(land, vec3(.03, .10, .12), exp(-q.y * 26.) * .7);
    color = mix(color, land, cover);
  }
  float bank = .004 + .008 * noise(vec2(q.x * 3., 1.));
  vec2 tree = firs(vec2(q.x, q.y - bank), .017, .058, 5.);
  float wood = max(tree.x, smoothstep(bank + edge, bank - edge, q.y));
  color = mix(color, vec3(.005, .012, .018), wood);
  return vec4(color, clear * (1. - cover) * (1. - wood));
}

void main() {
  vec2 q = gl_FragCoord.xy / size.y;
  q.x += lean.x * .005;
  float up = q.y - SHORE;
  if (up >= 0.) { vec4 seen = view(vec2(q.x, up)); gl_FragColor = vec4(smoothShades(seen.rgb), 1. - seen.a * .92); return; }
  float depth = -up / SHORE;
  float away = 1. / (.07 + depth);
  float ripple = noise(vec2(q.x * 9. * away * .4, away * 8. + time * .22)) - .5;
  vec3 color = view(vec2(q.x + ripple * .006, -up * 1.5 + ripple * .028 * depth + .003)).rgb;
  gl_FragColor = vec4(smoothShades(color * mix(.72, .3, depth)), 1.);
}
`
