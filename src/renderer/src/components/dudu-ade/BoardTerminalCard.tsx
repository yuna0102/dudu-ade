import { memo } from 'react'
import { SquareArrowOutUpRight, SquareTerminal } from 'lucide-react'
import { AgentTerminalPreview } from '@/components/dashboard-popout/AgentTerminalPreview'
import { revealDashboardAgent } from '@/components/dashboard/reveal-dashboard-agent'
import { Button } from '@/components/ui/button'
import type { WorktreeStatus } from '@/lib/worktree-status'
import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import type { BoardCardGeometry } from './board-layout-state'
import type { BoardTerminal } from './board-terminal-listing'
import { AgentStatusChip, ModelBadge } from './BoardAgentBadges'
import { BoardCardFrame } from './BoardCardFrame'
import type { BoardCardChange } from './use-board-card-drag'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore } from './dudu-ade-store'

export function boardTerminalTitle(terminal: BoardTerminal): string {
  return terminal.title || terminal.branch || terminal.handle
}

export const BoardTerminalCard = memo(function BoardTerminalCard({
  terminal,
  workspaceName,
  geometry,
  zoom,
  status,
  model,
  highlighted,
  onCommitCard
}: {
  terminal: BoardTerminal
  workspaceName: string
  geometry: BoardCardGeometry
  zoom: number
  status: WorktreeStatus | undefined
  model: TerminalAgentModel | undefined
  highlighted: boolean
  onCommitCard: (key: string, geometry: BoardCardGeometry, change: BoardCardChange) => void
}): React.JSX.Element {
  const removeCard = useDuduAdeStore((s) => s.removeCard)
  const closePanel = useDuduAdeStore((s) => s.closePanel)
  const live = terminal.ptyId !== null && terminal.connected
  const reveal = (): void => {
    closePanel()
    revealDashboardAgent({
      repoId: '',
      worktreeId: terminal.worktreeId,
      tabId: terminal.tabId,
      leafId: terminal.leafId
    })
  }
  return (
    <BoardCardFrame
      geometry={geometry}
      zoom={zoom}
      highlighted={highlighted}
      onCommit={(next, change) => onCommitCard(terminal.key, next, change)}
      onRemove={() => removeCard(terminal.key)}
      icon={<SquareTerminal className="size-3.5 shrink-0 text-muted-foreground" />}
      title={boardTerminalTitle(terminal)}
      subtitle={workspaceName}
      badges={
        <div className="flex shrink-0 items-center gap-1">
          <ModelBadge model={model} />
          <AgentStatusChip status={status} />
        </div>
      }
      actions={
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={DUDU_ADE_COPY.openInWorkspace}
          title={DUDU_ADE_COPY.openInWorkspace}
          onClick={reveal}
        >
          <SquareArrowOutUpRight />
        </Button>
      }
    >
      {live && terminal.ptyId ? (
        // Scale-only preview: the board never resizes the real pane's PTY or steals focus.
        <AgentTerminalPreview
          ptyId={terminal.ptyId}
          className="h-full"
          claimPtyGrid={false}
          focusOnConnect={false}
        />
      ) : (
        <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
          {DUDU_ADE_COPY.terminalOffline}
        </div>
      )}
    </BoardCardFrame>
  )
})
