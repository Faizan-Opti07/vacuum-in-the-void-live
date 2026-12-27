/*
 * The logo as SVG text: a burning black hole with a sharp V and v locked together in front of it.
 * One drawing for every place: the top bar and certificates (Brand.tsx), the opening splash (put into
 * index.html by vite.config.ts, so that it shows before any script has loaded) and public/favicon.svg.
 * The colours are the theme's --accent and --accent-2. The parts have class names for the animations.
 */

/** A curved flame that starts thin, swells and ends in a point. Angles in degrees, clockwise. */
function flame(from: number, sweep: number, radius: number, width: number) {
  const outer: string[] = []
  const inner: string[] = []
  for (let i = 0; i <= 28; i += 1) {
    const k = i / 28
    const angle = (from + sweep * k) * Math.PI / 180
    const thick = width * Math.sin(Math.PI * k ** 1.7) ** 1.25
    const at = (r: number) => `${(32 + Math.cos(angle) * r).toFixed(2)} ${(32 + Math.sin(angle) * r).toFixed(2)}`
    outer.push(at(radius))
    inner.unshift(at(radius - thick))
  }
  return `M${[...outer, ...inner].join('L')}Z`
}

const BIG_V = 'M13 18h8.6l5.8 16.2L33.2 18h8.2L30.2 47h-5.8z'
const SMALL_V = 'M33 25.6h6.2l3.7 11.2 3.7-11.2h5.9L45.2 47h-4.7z'

/** `id` keeps the gradients of several logos on one page apart. */
export function logoInside(id: string) {
  const stop = (at: number, color: string, opacity = 1) => `<stop offset="${at}" style="stop-color:${color};stop-opacity:${opacity}"/>`
  const hot = 'color-mix(in srgb, var(--accent) 45%, #fff)'
  return `<defs>
<radialGradient id="${id}-glow">${stop(0.55, 'var(--accent)', 0.75)}${stop(0.78, 'var(--accent-2)', 0.32)}${stop(1, 'var(--accent-2)', 0)}</radialGradient>
<linearGradient id="${id}-big" x1="0" y1="0" x2="0" y2="1">${stop(0, hot)}${stop(0.45, 'var(--accent)')}${stop(1, 'color-mix(in srgb, var(--accent) 72%, #000)')}</linearGradient>
<linearGradient id="${id}-small" x1="0" y1="0" x2="0" y2="1">${stop(0.3, '#fff')}${stop(1, 'color-mix(in srgb, var(--accent-2) 45%, #fff)')}</linearGradient>
</defs>
<circle class="logo-glow" cx="32" cy="32" r="38" fill="url(#${id}-glow)"/>
<g class="logo-fire">
<path d="${flame(185, 215, 32, 7.6)}" style="fill:var(--accent)"/>
<path d="${flame(5, 215, 32, 7.6)}" style="fill:var(--accent-2)"/>
<path d="${flame(230, 170, 28.6, 4)}" fill="#fff"/>
<path d="${flame(50, 170, 28.6, 3.6)}" style="fill:${hot}"/>
</g>
<g class="logo-hole">
<circle cx="32" cy="32" r="23" fill="#000"/>
<circle cx="32" cy="32" r="23.4" fill="none" stroke="#fff" stroke-width="1.7"/>
</g>
<g class="logo-letters" stroke-linejoin="miter">
<path class="logo-small" d="${SMALL_V}" fill="url(#${id}-small)" stroke="#000" stroke-width="2.6" paint-order="stroke"/>
<path class="logo-big" d="${BIG_V}" fill="url(#${id}-big)" stroke="#000" stroke-width="2.4" paint-order="stroke"/>
</g>`
}


export const logoSvg = (id: string, className: string) => `<svg class="${className}" viewBox="0 0 64 64" aria-hidden="true">${logoInside(id)}</svg>`

/** What the splash adds around the logo: stars that fall into the hole. Written by a formula, so every build is the same. */
export function splashInside() {
  const layer = (n: number) => `<svg class="splash-stars" viewBox="-100 -100 200 200" style="--n:${n}">${Array.from({ length: 34 }, (_, i) => {
    const angle = (i * 137.5 + n * 47) * Math.PI / 180
    const near = 34 + (i * 29 + n * 13) % 58
    const at = (r: number) => `${(Math.cos(angle) * r).toFixed(1)} ${(Math.sin(angle) * r).toFixed(1)}`
    return `<path d="M${at(near)}L${at(near + 3 + (i * 7) % 9)}" stroke="${i % 3 === 0 ? 'var(--accent)' : i % 3 === 1 ? 'var(--accent-2)' : '#fff'}" stroke-width="${i % 5 === 0 ? 0.42 : 0.2}" stroke-linecap="round"/>`
  }).join('')}</svg>`
  return `${[0, 1, 2].map(layer).join('')}<i class="splash-wave"></i>${logoSvg('splash-logo', 'splash-logo')}<p><b>VACUUM</b><span>in the void</span></p>`
}
