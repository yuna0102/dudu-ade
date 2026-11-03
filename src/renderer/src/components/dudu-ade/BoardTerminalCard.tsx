import { memo } from 'react'
import { SquareArrowOutUpRight, SquareTerminal } from 'lucide-react'
import { AgentTerminalPreview } from '@/components/dashboard-popout/AgentTerminalPreview'
import { revealDashboardAgent } from '@/components/dashboard/reveal-dashboard-agent'
import { Button } from '@/components/ui/button'
import type { BoardCardGeometry } from './board-layout-state'
import type { BoardTerminal } from './board-terminal-listing'
import { BoardCardFrame } from './BoardCardFrame'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore } from './dudu-ade-store'

export const BoardTerminalCard = memo(function BoardTerminalCard({
  terminal,
  workspaceName,
  geometry,
  zoom
}: {
  terminal: BoardTerminal
  workspaceName: string
  geometry: BoardCardGeometry
  zoom: number
}): React.JSX.Element {
  const setTerminalCard = useDuduAdeStore((s) => s.setTerminalCard)
  const hideTerminal = useDuduAdeStore((s) => s.hideTerminal)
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
      onCommit={(next) => setTerminalCard(terminal.key, next)}
      onRemove={() => hideTerminal(terminal.key)}
      icon={<SquareTerminal className="size-3.5 shrink-0 text-muted-foreground" />}
      title={terminal.title || terminal.branch || terminal.handle}
      subtitle={workspaceName}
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
