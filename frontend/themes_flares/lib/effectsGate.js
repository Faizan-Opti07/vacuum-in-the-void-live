// Effects_Gate: decides whether Background_Effects animate and whether
// interaction effects play (Req 9.16).
//
// background:
//   'animate' iff the Reduced_Motion_Preference is inactive, the
//             Reduce_Effects_Setting is off and the page is visible
//   'paused'  when effects are enabled but the page is hidden
//   'static'  when effects are disabled
// interactions: true iff the Reduced_Motion_Preference is inactive and the
//               Reduce_Effects_Setting is off
export function effectsGate({ reducedMotion, reduceEffects, pageVisible } = {}) {
  const enabled = !reducedMotion && !reduceEffects;
  let background;
  if (!enabled) background = 'static';
  else if (pageVisible) background = 'animate';
  else background = 'paused';
  return { background, interactions: enabled };
}
