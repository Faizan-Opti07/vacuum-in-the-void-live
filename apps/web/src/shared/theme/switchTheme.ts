import { prefersStill } from '@/shared/motion/prefersStill'
import { setTheme, type SwitchEffect, type Theme } from './theme'

const LENGTH_MS: Record<SwitchEffect, number> = { 'suck-in': 800, freeze: 800, bloom: 800, flare: 700, reveal: 600 }
let running = false

/** Switches theme with that theme's own effect. The colours change half-way, while the screen is covered. */
export function switchTheme(theme: Theme, origin: { x: number; y: number }) {
  if (running) return
  if (!theme.effect || prefersStill()) return setTheme(theme)

  running = true
  const half = LENGTH_MS[theme.effect] / 2
  const cover = document.createElement('div')
  cover.className = 'theme-switch'
  cover.dataset.effect = theme.effect
  cover.dataset.to = theme.id
  cover.setAttribute('aria-hidden', 'true')
  const reach = Math.hypot(Math.max(origin.x, innerWidth - origin.x), Math.max(origin.y, innerHeight - origin.y))
  cover.style.setProperty('--x', `${origin.x}px`)
  cover.style.setProperty('--y', `${origin.y}px`)
  cover.style.setProperty('--size', `${reach * 2.3}px`)
  cover.innerHTML = '<i></i>'.repeat(theme.effect === 'freeze' ? 4 : theme.effect === 'bloom' ? 5 : 1)
  document.body.append(cover)

  const page = theme.effect === 'suck-in' ? document.querySelector<HTMLElement>('.app') : null
  // Always bring the page back, even if the browser paused the animation.
  const restore = () => page?.getAnimations().forEach(animation => animation.cancel())
  if (page) {
    page.style.transformOrigin = `50% ${scrollY + innerHeight / 2}px`
    page.animate([{ transform: 'none', opacity: 1 }, { transform: 'rotate(120deg) scale(.02)', opacity: 0.2 }], { duration: half, easing: 'cubic-bezier(.5, 0, .9, .5)', fill: 'forwards' })
  }
  for (const part of cover.children) part.animate([{ scale: 0 }, { scale: 1 }], { duration: half, easing: 'ease-in', fill: 'forwards' })

  window.setTimeout(() => {
    setTheme(theme)
    if (page) {
      restore()
      page.animate([{ transform: 'rotate(-90deg) scale(.02)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: half, easing: 'cubic-bezier(.16, 1, .3, 1)' })
    }
    cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: half, fill: 'forwards' })
    window.setTimeout(() => {
      cover.remove()
      restore()
      if (page) page.style.transformOrigin = ''
      running = false
    }, half)
  }, half)
}
