/** The sun through a telescope: boiling gas, dark spots, arches of plasma and the corona. */
export const solarFlareShader = /* glsl */ `
vec3 heat(float t) {
  vec3 color = mix(vec3(.16, .012, .005), vec3(.78, .13, .02), smoothstep(0., .38, t));
  color = mix(color, vec3(1., .46, .07), smoothstep(.3, .64, t));
  return mix(color, vec3(1., .88, .56), smoothstep(.6, 1.05, t));
}

void main() {
  vec2 q = gl_FragCoord.xy / size.y;
  vec2 p = (q - spot.xy) / spot.z;
  float d = length(p);
  vec2 dir = p / max(d, .001);
  vec3 color = vec3(0.);

  // Corona: long streamers that thin out into space
  float outside = max(0., d - 1.);
  float stream = fbm(vec3(dir * 2.6, d * .35 - time * .035));
  float fine = noise(vec3(dir * 13., d * .8 - time * .1));
  float corona = exp(-outside * (1.7 - stream * 1.15)) * (.32 + .95 * stream * stream + .16 * fine) / (1. + outside * .55);
  color += vec3(1., .40, .12) * corona * (.62 + power * .45);
  color += vec3(1., .74, .42) * exp(-outside * 6.5) * (.55 + power * .3);
  // Far away only a red haze is left, in slow veils
  float veil = fbm(q * 1.7 + vec2(time * .006, 0.) + fbm(q * 2.3 - time * .004));
  color += vec3(.30, .055, .022) * smoothstep(.2, .95, veil) * (.35 + .65 * exp(-d * .16));

  // Prominences: gas held up by magnetic arches at the rim
  if (d > .9 && d < 2.3) {
    float around = noise(vec3(dir * 2.2, time * .03 + 4.));
    float reach = .10 + .85 * smoothstep(.52, .84, around) * (1. + power * .5);
    vec3 flow = vec3(dir * 6.5, d * 3.4 - time * .11);
    flow += 1.4 * vec3(noise(flow * .8), noise(flow * .8 + 9.), 0.);
    float thread = 1. - abs(fbm(flow) * 2. - 1.);
    float arch = pow(thread, 7.) * smoothstep(reach, reach * .15, outside) * smoothstep(.93, 1.0, d);
    color += mix(vec3(1., .20, .05), vec3(1., .62, .25), thread * thread * exp(-outside * 3.)) * arch * 1.5;
  }

  // The surface
  if (d < 1.02) {
    float z = sqrt(max(0., 1. - min(d, 1.) * min(d, 1.)));
    float turn = time * .012;
    vec3 n = vec3(p.x * cos(turn) + z * sin(turn), p.y, z * cos(turn) - p.x * sin(turn));
    vec3 s = n * 6.4;
    s += .7 * vec3(fbm(s + time * .02), fbm(s + 7. - time * .017), fbm(s + 13.));
    float boil = fbm(s * 2.6 + vec3(0., 0., time * .045));
    float grain = noise(n * 34. + vec3(0., time * .12, 0.)) * .5 + noise(n * 71. - vec3(time * .15, 0., 0.)) * .5;
    float spots = smoothstep(.66, .80, fbm(n * 3.1 + 21.));
    float bright = smoothstep(.5, .85, fbm(n * 3.1 + 24.6)); // Active regions around the spots
    float t = .34 + .62 * boil + .22 * (grain - .5) + .30 * bright - .62 * spots + power * .09;
    t *= .42 + .58 * pow(z, .55); // The rim is cooler and darker.
    vec3 surface = heat(t) + vec3(1., .30, .08) * pow(1. - z, 3.5) * .55;
    color = mix(color, surface, smoothstep(1.012, .992, d));
  }
  color = 1. - exp(-color * 1.35);
  float cover = clamp(max(color.r, color.g), smoothstep(1.02, .99, d), 1.);
  gl_FragColor = vec4(smoothShades(color), cover);
}
`
