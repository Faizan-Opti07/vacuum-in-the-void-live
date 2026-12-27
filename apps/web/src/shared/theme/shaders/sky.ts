/** Deep space: a glowing cloud of gas cut by dark dust, in the two colours of the theme. */
export const nebulaShader = /* glsl */ `
void main() {
  vec2 q = gl_FragCoord.xy / size.y;
  float wide = size.x / size.y;
  q = vec2(q.x - wide * .5, q.y - .5) + lean * vec2(.012, -.012);
  float s = time * .0035;
  vec2 p = q * 1.35 + vec2(3.1, 1.7);
  vec2 one = vec2(fbm(p + s), fbm(p + vec2(5.2, 1.3) - s));
  vec2 two = vec2(fbm(p * 1.6 + 1.1 * one + vec2(1.7, 9.2) + s), fbm(p * 1.6 + 1.1 * one + vec2(8.3, 2.8)));
  float gas = fbm(p * 1.5 + 1.0 * two) * .72 + fbm(p * 5.2 + two * 1.3 + 9.) * .28;
  float dust = fbm(p * 2.4 + one * 1.2 + 4.) * .6 + ridges(p * 3.6 + two + 2.) * .4;
  // The cloud lies across the page from the upper right; the middle stays darker for reading.
  float band = exp(-pow((q.y - q.x * .42 - .10) * 1.75, 2.));
  float thick = smoothstep(.36, .74, gas) * (.18 + .82 * band);
  vec3 color = mix(c1 * c1, c2 * c2, smoothstep(.36, .64, two.x + (one.y - .5) * .6)) * thick * .85;
  color += mix(c1, vec3(1., .93, .88), .55) * pow(thick, 3.2) * 1.0;
  color *= mix(1., .10, smoothstep(.44, .66, dust) * smoothstep(.08, .5, band));
  color += mix(c1, c2, one.y) * .035 * band;
  color *= .34 + .66 * smoothstep(.12, .85, length(q * vec2(.75, 1.)));
  color = 1. - exp(-color * 1.5);
  gl_FragColor = vec4(smoothShades(color), max(color.r, max(color.g, color.b)) * .85);
}
`

/** Night clouds opening around a clearing full of stars. The clearing is see-through. */
export const clearingShader = /* glsl */ `
void main() {
  vec2 q = gl_FragCoord.xy / size.y;
  float wide = size.x / size.y;
  q += lean * vec2(.008, -.008);
  vec2 at = vec2(wide * .76, .70);
  vec2 off = (q - at) * vec2(.72, 1.15);
  float far = length(off);
  vec2 p = q * vec2(1.7, 2.5) + vec2(time * .007, 0.);
  vec2 warp = vec2(fbm(p * .8 + 3.), fbm(p * .8 + 19. - time * .004));
  float cloud = fbm(p + warp * 1.5);
  vec2 toLight = normalize(at - q + .001) * .17;
  float beside = fbm(p + warp * 1.5 + toLight * vec2(1.7, 2.5));
  float cover = smoothstep(.20, .66, far + (cloud - .5) * 1.1);
  float lit = clamp(.32 + (cloud - beside) * 3.6, 0., 1.);
  // Starlight from the clearing silvers the edges; the rest is deep blue-violet.
  float shine = exp(-far * 3.1);
  vec3 color = mix(vec3(.022, .024, .044), vec3(.15, .15, .225), lit);
  color += (mix(c2, vec3(.75, .8, 1.), .55) * lit * .8 + c1 * pow(lit, 3.) * .12) * shine * smoothstep(1., .35, cover);
  color *= .55 + .45 * smoothstep(1.4, .2, far);
  vec3 behind = mix(vec3(.018, .028, .075), c2 * .13, fbm(q * 2.2 + 40.)) * (1. - cover);
  float milky = exp(-pow((off.x * .75 + off.y) * 7., 2.)) * smoothstep(.36, .75, fbm(q * 5. + 8.));
  behind += vec3(.34, .33, .46) * milky * (1. - cover) * .7;
  gl_FragColor = vec4(smoothShades(color * cover + behind), .12 + .88 * cover);
}
`

/** A bright morning sky with soft white clouds, pale enough for dark text. */
export const daylightShader = /* glsl */ `
void main() {
  vec2 q = gl_FragCoord.xy / size.y;
  vec2 p = q * vec2(1.05, 2.1) + vec2(time * .006, 0.);
  vec2 warp = vec2(fbm(p + 3.), fbm(p + 21.));
  float cloud = fbm(p * 1.25 + warp * 1.35);
  float above = fbm(p * 1.25 + warp * 1.35 + vec2(.10, .20));
  float cover = smoothstep(.42, .70, cloud);
  float lit = clamp(.72 + (cloud - above) * 2.6, 0., 1.);
  vec3 sky = mix(vec3(.955, .97, .99), mix(vec3(.72, .84, .965), c1, .05), smoothstep(-.1, 1.05, q.y));
  vec3 white = mix(vec3(.845, .88, .935), vec3(1.), lit);
  gl_FragColor = vec4(smoothShades(mix(sky, white, cover * .95)), 1.);
}
`
