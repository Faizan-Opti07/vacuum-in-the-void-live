// Theme_Engine reducer (Req 7.3, 8.5, 9.13, 9.15, 9.16). Pure.
import { THEMES } from '../theme/themes.js';
import { createQueueState, queueReducer } from '../theme/transitionQueue.js';

/**
 * @typedef {object} ThemeState
 * @property {import('../theme/transitionQueue.js').QueueState} queue
 * @property {import('../theme/themes.js').ThemeId} themeId  Theme whose transition has finished
 * @property {import('../theme/themes.js').ThemeId | null} queuedThemeId
 * @property {null | { kind: string, from: string, to: string, origin: {x:number,y:number} | null,
 *   midpointReached: boolean }} transition
 * @property {boolean} reduceEffects
 * @property {boolean} systemReducedMotion
 * @property {boolean} pageVisible
 */

/**
 * @param {{ themeId: import('../theme/themes.js').ThemeId, reduceEffects?: boolean,
 *   systemReducedMotion?: boolean, pageVisible?: boolean }} init
 * @returns {ThemeState}
 */
export function createThemeState({
  themeId,
  reduceEffects = false,
  systemReducedMotion = false,
  pageVisible = true,
}) {
  return {
    queue: createQueueState(themeId),
    themeId,
    queuedThemeId: null,
    transition: null,
    reduceEffects: Boolean(reduceEffects),
    systemReducedMotion: Boolean(systemReducedMotion),
    pageVisible: Boolean(pageVisible),
  };
}

function withQueue(state, queue, origin) {
  const running = queue.running;
  let transition = state.transition;
  if (running === null) transition = null;
  else if (!transition || transition.to !== running) {
    transition = {
      kind: THEMES[running].transition,
      from: queue.active,
      to: running,
      origin: origin ?? null,
      midpointReached: false,
    };
  }
  return { ...state, queue, themeId: queue.active, queuedThemeId: queue.queued, transition };
}

/**
 * Actions: THEME_REQUESTED{id, origin}, TRANSITION_MIDPOINT, TRANSITION_FINISHED,
 * REDUCE_EFFECTS_SET{value}, SYSTEM_MOTION_CHANGED{value}, VISIBILITY_CHANGED{value}.
 * No-op and unknown actions return the same state object.
 * @param {ThemeState} state
 * @param {{ type: string, [key: string]: any }} action
 * @returns {ThemeState}
 */
export function themeReducer(state, action) {
  switch (action?.type) {
    case 'THEME_REQUESTED': {
      const queue = queueReducer(state.queue, { type: 'REQUEST', id: action.id });
      if (queue === state.queue) return state;
      return withQueue(state, queue, action.origin);
    }
    case 'TRANSITION_MIDPOINT':
      if (!state.transition || state.transition.midpointReached) return state;
      return { ...state, transition: { ...state.transition, midpointReached: true } };
    case 'TRANSITION_FINISHED': {
      const queue = queueReducer(state.queue, { type: 'FINISH' });
      if (queue === state.queue) return state;
      return withQueue({ ...state, transition: null }, queue, null);
    }
    case 'REDUCE_EFFECTS_SET': {
      const value = Boolean(action.value);
      return value === state.reduceEffects ? state : { ...state, reduceEffects: value };
    }
    case 'SYSTEM_MOTION_CHANGED': {
      const value = Boolean(action.value);
      return value === state.systemReducedMotion ? state : { ...state, systemReducedMotion: value };
    }
    case 'VISIBILITY_CHANGED': {
      const value = Boolean(action.value);
      return value === state.pageVisible ? state : { ...state, pageVisible: value };
    }
    default:
      return state;
  }
}
