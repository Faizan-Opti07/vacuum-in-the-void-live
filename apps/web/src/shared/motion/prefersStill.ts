/** True when the visitor asked their system for less motion, or cannot see the page right now. */
export const prefersStill = () => document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches
