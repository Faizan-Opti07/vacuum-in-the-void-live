/**
 * A black hole with a glowing disk. Light really is bent here: every ray is followed on its curved
 * path (Schwarzschild metric), so the far side of the disk appears above and below the shadow.
 * Lengths are in units of the hole's own radius.
 */
export const blackHoleShader = /* glsl */ `
const float INNER = 2.7;
const float OUTER = 9.5;

/** Colour and thickness of the disk gas where a ray crosses it. */
vec4 disk(vec3 at, vec3 ray) {
  float r = length(at.xz);
  float a = atan(at.z, at.x);
  float fade = smoothstep(INNER, INNER + .55, r) * smoothstep(OUTER, OUTER * .5, r);
  if (fade <= 0.) return vec4(0.);
  // Inner gas orbits faster. Two copies take turns, so the swirl never winds up too tightly.
  float gas = 0.;
  for (int i = 0; i < 2; i++) {
    float k = fract(time * .028 + float(i) * .5);
    float turned = a - 9. * k * pow(r / INNER, -1.5) * 2.2;
    vec3 swirl = vec3(cos(turned) * 2.1, sin(turned) * 2.1, r * 2.9 + float(i) * 7.);
    float lanes = fbm(swirl) * .62 + noise(vec3(swirl.xy * 1.6, r * 5.5)) * .38;
    gas += lanes * (1. - abs(k * 2. - 1.));
  }
  gas = smoothstep(.24, .86, gas);
  float heat = pow(INNER / r, 1.5);
  // Gas coming towards us is brighter and whiter, gas moving away is dimmer and redder.
  vec3 along = normalize(vec3(-at.z, 0., at.x));
  float speed = sqrt(.5 / max(r - 1., .6)) * .82;
  float shift = 1. / (1. + speed * dot(along, ray));
  float light = pow(shift, 3.2) * heat;
  vec3 tint = mix(c2 * c2 * .7, c1, smoothstep(.12, .5, heat * shift));
  tint = mix(tint, c3, smoothstep(.55, 1.35, heat * shift));
  return vec4(tint * (.10 + 1.75 * gas) * (light * 1.5 + .05), fade * (.32 + .68 * gas));
}

/** Faint dust and star clouds in the direction of a ray. */
vec3 space(vec3 ray) {
  float band = exp(-pow((ray.y + ray.x * .34) * 3.1, 2.));
  float dust = fbm(ray * 3.4 + 2.) ;
  float dark = fbm(ray * 7.5 + 11.);
  return mix(c2, c4, .35) * band * dust * smoothstep(.75, .3, dark) * .26 + c2 * .05 * smoothstep(.45, .8, dust);
}

void main() {
  vec2 q = gl_FragCoord.xy / size.y - spot.xy;
  vec2 p = q / spot.z * 2.6; // The shadow looks 2.6 times as wide as the hole is.
  float roll = -.12;
  p = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * p;

  float raise = .21 + lean.y * .035;
  float swing = lean.x * .07;
  mat3 aim = mat3(1., 0., 0., 0., cos(raise), sin(raise), 0., -sin(raise), cos(raise));
  mat3 spin = mat3(cos(swing), 0., -sin(swing), 0., 1., 0., sin(swing), 0., cos(swing));
  const float FAR = 24.;
  vec3 at = spin * aim * vec3(p * 1.0, -FAR);
  vec3 ray = spin * aim * normalize(vec3(p * .012, 1.));

  vec3 light = vec3(0.);
  float open = 1.;
  float nearest = length(p);
  if (nearest < OUTER * 1.35) {
    vec3 v = ray;
    vec3 swept = cross(at, v);
    float spinning = dot(swept, swept);
    for (int i = 0; i < 120; i++) {
      float r = length(at);
      if (r < 1.) { open = 0.; break; }
      if (r > FAR + 6.) break;
      float dt = clamp((r < 4. ? .085 : .13) * (r - .55), .03, 1.8);
      if (abs(at.y) < r * .2) dt = min(dt, .3 + r * .055);
      v -= 1.5 * spinning * at / pow(r, 5.) * dt;
      vec3 next = at + v * dt;
      if (at.y * next.y < 0.) {
        vec4 gas = disk(mix(at, next, at.y / (at.y - next.y)), normalize(v));
        light += open * gas.a * gas.rgb;
        open *= 1. - gas.a * .86;
        if (open < .02) break;
      }
      at = next;
    }
    ray = normalize(v);
  }
  else ray = normalize(vec3(ray.xy - normalize(p) * 2. / nearest, ray.z)); // Far out the bend is slight.
  light += open * space(ray);
  // Glow in the camera
  light += c1 * (exp(-nearest * .3) * .09 * open + exp(-abs(nearest - 2.75) * 2.4) * .05);
  light = 1. - exp(-light * 1.25);
  gl_FragColor = vec4(smoothShades(light), max(1. - open, max(light.r, max(light.g, light.b))));
}
`
