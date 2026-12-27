// Latest-selection-wins Theme_Transition queue (Req 8.5).
// Pure reducer used inside the theme reducer.
import { isThemeId } from './preference.js';

/**
 * @typedef {object} QueueState
 * @property {import('./themes.js').ThemeId} active   Theme currently applied
 * @property {import('./themes.js').ThemeId | null} running  target of the running transition
 * @property {import('./themes.js').ThemeId | null} queued   latest selection made while running
 */

/**
 * @typedef {{ type: 'REQUEST', id: string } | { type: 'FINISH' }} QueueAction
 */

/**
 * @param {import('./themes.js').ThemeId} active
 * @returns {QueueState}
 */
export function createQueueState(active) {
  return { active, running: null, queued: null };
}

/**
 * - REQUEST while idle: starts a transition to `id` (ignored when `id` is already active).
 * - REQUEST while running: records `id` as the queued selection; a later request replaces it.
 *   Re-selecting the running target clears the queue.
 * - FINISH: `active` becomes the running target; a queued selection different from the
 *   new active Theme starts the next transition.
 * Unknown actions, invalid ids and no-op requests return the same state object.
 * @param {QueueState} state
 * @param {QueueAction} action
 * @returns {QueueState}
 */
export function queueReducer(state, action) {
  switch (action?.type) {
    case 'REQUEST': {
      const id = action.id;
      if (!isThemeId(id)) return state;
      if (state.running === null) {
        if (id === state.active) return state;
        return { ...state, running: id, queued: null };
      }
      const queued = id === state.running ? null : id;
      if (queued === state.queued) return state;
      return { ...state, queued };
    }
    case 'FINISH': {
      if (state.running === null) return state;
      const active = state.running;
      const next = state.queued !== null && state.queued !== active ? state.queued : null;
      return { active, running: next, queued: null };
    }
    default:
      return state;
  }
}
