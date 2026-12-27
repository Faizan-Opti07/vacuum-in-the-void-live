/** Dusk over a lake: a full moon, clouds lit from below, a snow-capped volcano and its reflection. */
export const sakuraShader = /* glsl */ `
const float SHORE = .25;

/** Height of the land above the shore, and which of the three ranges it belongs to. */
vec3 view(vec2 q) {
  float wide = size.x / size.y;
  float up = q.y;

  // Sky: warm at the horizon, violet above
  vec3 color = mix(vec3(.80, .43, .40), vec3(.50, .23, .37), smoothstep(0., .16, up));
  color = mix(color, vec3(.21, .11, .27), smoothstep(.1, .42, up));
  color = mix(color, vec3(.06, .04, .13), smoothstep(.34, .8, up));
  color += vec3(.34, .15, .06) * exp(-length((q - vec2(wide * .34, .02)) * vec2(.8, 2.6)) * 3.);

  // Moon and its glow; on narrow pages text sits on it, so it stays faint there
  vec2 at = vec2(wide * .8, .53);
  float bright = wide < 1. ? .3 : 1.;
  float far = length(q - at);
  color += vec3(1., .8, .72) * (exp(-far * 9.) * .3 + exp(-far * 2.6) * .13) * bright;
  vec4 face = moon((q - at) / .078);
  color = mix(color, face.rgb * vec3(1.02, .90, .88), face.a * bright);

  // Clouds in long banks; the side towards the light is brighter
  vec2 drift = vec2(q.x * 1.25 + time * .0045, up * 4.6);
  float warp = fbm(drift * .7 + 4.);
  float cloud = fbm(drift + warp * 1.1);
  float toLight = fbm(drift + warp * 1.1 + vec2(.10, -.22));
  float cover = smoothstep(.47, .74, cloud) * smoothstep(.02, .14, up);
  float lit = clamp((cloud - toLight) * 3.2 + .45, 0., 1.);
  vec3 shade = mix(vec3(.17, .09, .20), mix(vec3(.93, .53, .48), vec3(.55, .36, .52), smoothstep(.05, .5, up)), lit);
  shade += vec3(.5, .4, .38) * exp(-far * 5.) * lit * bright;
  color = mix(color, shade, cover * .82);

  // The volcano
  float x = q.x - wide * .36;
  float slope = .37 * exp(-max(0., abs(x) - .028) * 3.1) - .045;
  float rough = fbm(vec2(q.x * 9., 2.)) - .5;
  float top = slope + rough * .022 * smoothstep(.0, .2, abs(x) + .05) + (noise(q.x * vec2(60., 0.)) - .5) * .006;
  float edge = 1.6 / size.y;
  float mountain = smoothstep(top + edge, top - edge, up);
  if (mountain > 0.) {
    // Gullies run down from the summit
    float fan = x / (.09 + (.34 - up) * 1.1);
    float gully = ridges(vec2(fan * 5.5, up * 3. + 1.)) + .35 * ridges(vec2(fan * 15., up * 7.));
    float light = clamp(.5 + x * 1.5 + (gully - .55) * .9, 0., 1.);
    vec3 rock = mix(vec3(.11, .07, .16), vec3(.36, .20, .30), light);
    float line = .195 + (gully - .5) * .13 + rough * .05;
    vec3 snow = mix(vec3(.37, .30, .46), vec3(1., .80, .77), light);
    vec3 land = mix(rock, snow, smoothstep(line - .012, line + .02, up));
    land = mix(land, vec3(.62, .33, .40), .68 * exp(-up * 9.) + .16); // Haze gathers low
    color = mix(color, land, mountain);
  }

  // Two wooded ranges, darker towards the viewer
  float hill = .062 + .055 * fbm(vec2(q.x * 2.3 + 8., 1.)) + .006 * noise(q.x * vec2(70., 0.));
  color = mix(color, mix(vec3(.44, .23, .33), vec3(.25, .13, .24), smoothstep(0., .09, up)), smoothstep(hill + edge, hill - edge, up));
  float near = .012 + .062 * pow(fbm(vec2(q.x * 1.7 + 21., 4.)), 1.6) + .011 * noise(q.x * vec2(120., 0.)) + .006 * noise(q.x * vec2(260., 3.));
  color = mix(color, mix(vec3(.15, .075, .15), vec3(.085, .045, .10), smoothstep(0., .04, up)), smoothstep(near + edge, near - edge, up));

  // Mist drifting over the shore
  float mist = fbm(vec2(q.x * 2.2 - time * .012, up * 13.));
  color = mix(color, vec3(.80, .50, .53), exp(-up * 21.) * smoothstep(.25, .75, mist) * .5);
  return color;
}

void main() {
  vec2 q = gl_FragCoord.xy / size.y;
  float up = q.y - SHORE;
  if (up > 0.) { gl_FragColor = vec4(smoothShades(view(vec2(q.x + lean.x * .004, up))), 1.); return; }

  // Water: the view upside down, broken by ripples that grow towards the viewer
  float depth = -up / SHORE;
  float away = 1. / (.06 + depth);
  float ripple = noise(vec2(q.x * 7. * away * .5, away * 9. + time * .35)) - .5;
  ripple += .5 * (noise(vec2(q.x * 26. * away * .4 + 7., away * 24. - time * .6)) - .5);
  vec2 mirrored = vec2(q.x + ripple * .012 * (.4 + depth), -up * 1.35 + ripple * .035 * depth + .002);
  vec3 color = view(mirrored) * mix(vec3(.80, .74, .84), vec3(.34, .27, .42), depth);
  // Moonlight breaks into sparks
  float track = exp(-pow((q.x - size.x / size.y * .8) / (.035 + depth * .09), 2.));
  float spark = smoothstep(.66, .92, noise(vec2(q.x * 60. * away * .35, away * 46. + time * .9)));
  color += vec3(1., .80, .70) * track * (spark * .5 + .08) * (size.x < size.y ? .3 : 1.);
  color *= 1. - .35 * smoothstep(.5, 1., depth);
  gl_FragColor = vec4(smoothShades(color), 1.);
}
`
