import { LabShell } from '@/features/labs/terminal/LabShell'
import { createLinux } from '@/features/labs/terminal/linux'
import type { WorkspaceProps } from './types'

export function TerminalWorkspace({ lab, emit }: WorkspaceProps) {
  return <LabShell create={() => createLinux(lab)} emit={emit} />
}
