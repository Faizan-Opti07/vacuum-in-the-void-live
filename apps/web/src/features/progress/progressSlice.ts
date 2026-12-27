import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { emptyProgress, type CaseEntry, type GuideEntry, type LabEntry, type LessonEntry, type ProgressDocument } from './progressDocument'

/*
 * The learner's progress, kept in Redux. Every change is an action, so it can be followed in Redux DevTools.
 * Reducers only work out the next state. Reading and writing the browser storage is done by progressStore.ts.
 */
export interface ProgressState {
  /** The signed-in learner, or null for a guest. */
  owner: string | null
  document: ProgressDocument
  /** False when the last change came from the server or another tab. */
  local: boolean
}

/** When it happened: the time, and the calendar day for the activity chart. */
interface Stamp { at: number; day: string }

function addActivity(document: ProgressDocument, day: string, steps: number) {
  if (steps > 0) document.activity[day] = (document.activity[day] ?? 0) + steps
}

const slice = createSlice({
  name: 'progress',
  initialState: (): ProgressState => ({ owner: null, document: emptyProgress(), local: true }),
  reducers: {
    /** The document was read again: another person signed in, or another tab changed it. */
    loaded: (_state, action: PayloadAction<{ owner: string | null; document: ProgressDocument }>) => ({ ...action.payload, local: false }),
    /** Combined with what the server has. */
    synced: (state, action: PayloadAction<ProgressDocument>) => {
      state.document = action.payload
      state.local = false
    },
    labSaved: (state, { payload }: PayloadAction<Stamp & { slug: string; entry: Omit<LabEntry, 'updatedAt'> }>) => {
      const before = state.document.labs[payload.slug]?.completed.length ?? 0
      state.document.labs[payload.slug] = { ...payload.entry, updatedAt: payload.at }
      addActivity(state.document, payload.day, payload.entry.completed.length - before)
      state.local = true
    },
    lessonSaved: (state, { payload }: PayloadAction<Stamp & { id: string; entry: Omit<LessonEntry, 'updatedAt'> }>) => {
      const wasDone = state.document.lessons[payload.id]?.done ?? false
      state.document.lessons[payload.id] = { ...payload.entry, updatedAt: payload.at }
      addActivity(state.document, payload.day, payload.entry.done && !wasDone ? 1 : 0)
      state.local = true
    },
    caseSaved: (state, { payload }: PayloadAction<Stamp & { id: string; entry: Omit<CaseEntry, 'updatedAt'> }>) => {
      const before = state.document.cases[payload.id]?.solved.length ?? 0
      state.document.cases[payload.id] = { ...payload.entry, updatedAt: payload.at }
      addActivity(state.document, payload.day, payload.entry.solved.length - before)
      state.local = true
    },
    guideSaved: (state, { payload }: PayloadAction<{ slug: string; entry: Omit<GuideEntry, 'updatedAt'>; at: number }>) => {
      state.document.guides[payload.slug] = { ...payload.entry, updatedAt: payload.at }
      state.local = true
    },
    pledged: (state, action: PayloadAction<number>) => {
      state.document.pledgedAt = action.payload
      state.local = true
    },
  },
})

export const progressActions = slice.actions
export const createProgressStore = () => configureStore({ reducer: { progress: slice.reducer } })
export type RootState = ReturnType<ReturnType<typeof createProgressStore>['getState']>
