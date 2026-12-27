import type { Lab } from '@/features/labs/catalog/labs'

export interface WorkspaceProps {
  lab: Lab
  /** Report a learner action. The room page completes any task listening for this event. */
  emit: (event: string) => void
}
