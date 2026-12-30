import { memo, useRef, useState } from 'react'
import {
  Forward,
  MessageSquare,
  SquareArrowOutUpRight,
  SquareTerminal,
  Maximize2,
  Minimize2
} from 'lucide-react'
import { AgentTerminalPreview } from '@/components/dashboard-popout/AgentTerminalPreview'
import { revealDashboardAgent } from '@/components/dashboard/reveal-dashboard-agent'
import { Button } from '@/components/ui/button'
import type { WorktreeStatus } from '@/lib/worktree-status'
import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import type { BoardCardGeometry } from './board-layout-state'
import type { BoardTerminal } from './board-terminal-listing'
import { AgentStatusChip } from './BoardAgentBadges'
import { ModelChip } from './ModelChip'
import { BoardCardFrame } from './BoardCardFrame'
import { BoardCardLabel } from './BoardCardLabel'
import { EditableCardTitle } from './EditableCardTitle'
import { BoardChatLive, CHAT_RAIL_MIN_WIDTH } from './BoardChatLive'
import type { BoardCardChange } from './use-board-card-drag'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore } from './dudu-ade-store'
import { isStationaryClick } from './board-terminal-focus'
import { BoardSurfaceToggle } from './BoardSurfaceToggle'
import { AgentControls } from './AgentControls'
import { BoardActivityBand } from './BoardActivityBand'
import { paneKeyOf } from './board-agent-labels'
import { renameRemoteTerminal, revealRemoteTerminal } from './remote-board-actions'
import { REMOTE_CARD_HISTORY_ROWS, useRemoteCardStreams } from './use-remote-card-view'
import { useBoardCardInputFocus, useUnscaledTerminalMouse } from './use-unscaled-terminal-mouse'
import { useAppStore } from '@/store'
import { normalizeDesktopTerminalScrollbackRows } from '../../../../shared/terminal-scrollback-policy'

/**
 * Replays a click on the terminal under the lock layer: a move first so xterm finds the link under the pointer,
 * then press and release on the next frame. Text without a link just gets an ordinary click.
 */
export async function clickThroughToTerminal(
  lock: HTMLElement,
  x: number,
  y: number
): Promise<void> {
  lock.style.pointerEvents = 'none'
  const target = document.elementFromPoint(x, y)
  lock.style.pointerEvents = ''
  if (!target?.closest('.xterm-screen')) {
    return
  }
  const fire = (type: string): void => {
    target.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: x,
        clientY: y,
        button: 0,
        buttons: type === 'mousedown' ? 1 : 0
      })
    )
  }
  fire('mousemove')
  await new Promise((resolve) => requestAnimationFrame(resolve))
  fire('mousedown')
  fire('mouseup')
  fire('click')
}

const GENERIC_TERMINAL_TITLE = /^(?:Terminal\s+\d+|zsh|bash|fish|sh|antigravity|agy)$/i

/** A window's title without the status mark an agent puts in front of it. */
export function boardTerminalTitle(terminal: BoardTerminal): string {
  const title = terminal.title?.replace(/^[^\p{L}\p{N}]+/u, '').trim()
  return title || terminal.branch || terminal.handle
}

/** The role name when the window has one; a generic "Terminal N" still yields to a real session title (e.g. /rename). */
export function cardDisplayTitle(
  terminal: BoardTerminal,
  names: Readonly<Record<string, string>> | undefined
): string {
  const saved = names?.[terminal.key]
  const live = boardTerminalTitle(terminal)
  if (saved && (!GENERIC_TERMINAL_TITLE.test(saved) || GENERIC_TERMINAL_TITLE.test(live))) {
    return saved
  }
  return live
}

export const BoardTerminalCard = memo(function BoardTerminalCard({
  terminal,
  folderName,
  folderPath,
  geometry,
  zoom,
  status,
  unread,
  model,
  highlighted,
  onCommitCard,
  onStartLink,
  focused,
  onActivate,
  displayTitle,
  onScreen
}: {
  terminal: BoardTerminal
  folderName: string
  folderPath: string
  geometry: BoardCardGeometry
  zoom: number
  status: WorktreeStatus | undefined
  unread?: boolean
  model: TerminalAgentModel | undefined
  highlighted: boolean
  onCommitCard: (key: string, geometry: BoardCardGeometry, change: BoardCardChange) => void
  onStartLink?: (key: string, event: React.PointerEvent) => void
  focused: boolean
  onActivate: (key: string) => void
  displayTitle: string
  /** Near enough to read: off screen a chat stops its heavier updates and a paired Mac's terminal its stream. */
  onScreen: boolean
}): React.JSX.Element {
  const removeCard = useDuduAdeStore((s) => s.removeCard)
  const setCards = useDuduAdeStore((s) => s.setCards)
  const updateBoard = useDuduAdeStore((s) => s.updateBoard)
  const closePanel = useDuduAdeStore((s) => s.closePanel)
  const savedName = useDuduAdeStore((s) => s.board.names?.[terminal.key])
  const renameTerminal = (next: string | undefined): void => {
    updateBoard((board) => {
      const names = { ...board.names }
      if (next) {
        names[terminal.key] = next
      } else {
        delete names[terminal.key]
      }
      return { names }
    })
    if (terminal.hostId) {
      renameRemoteTerminal(terminal, next)
    } else if (!terminal.chat) {
      useAppStore.getState().setTabCustomTitle(terminal.tabId, next ?? null)
    }
  }
  const live = terminal.ptyId !== null && terminal.connected
  const bodyRef = useRef<HTMLDivElement>(null)
  useUnscaledTerminalMouse(bodyRef)
  useBoardCardInputFocus(bodyRef, focused)
  const pressAt = useRef<{ x: number; y: number } | null>(null)
  const fontSize = useAppStore((s) => s.settings?.terminalFontSize)
  const remote = terminal.hostId !== undefined
  // A paired Mac's window is resized only on request and never remembered: waking this Mac must not shrink it there.
  const [fitHere, setFitHere] = useState(false)
  const [remoteView, setRemoteView] = useState(0)
  const fitPty = remote ? fitHere : geometry.fitPty === true
  const streams = useRemoteCardStreams(remote, onScreen, focused)
  // History a card replays and keeps follows the same setting as real panes; main caps it again.
  const scrollbackRows = useAppStore((s) =>
    normalizeDesktopTerminalScrollbackRows(s.settings?.terminalScrollbackRows)
  )
  const reveal = (): void => {
    if (terminal.hostId) {
      if (revealRemoteTerminal(terminal, terminal.hostId)) {
        closePanel()
      }
      return
    }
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
      focused={focused}
      floatingLabel={
        <BoardCardLabel
          terminal={terminal}
          title={displayTitle}
          status={status}
          unread={unread}
          model={model}
          onActivate={() => onActivate(terminal.key)}
        />
      }
      onCommit={(next, change) =>
        onCommitCard(
          terminal.key,
          change === 'resize' && !remote ? { ...next, fitPty: true } : next,
          change
        )
      }
      onRemove={() => removeCard(terminal.key)}
      onStartLink={onStartLink ? (event) => onStartLink(terminal.key, event) : undefined}
      icon={
        terminal.chat ? (
          <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <SquareTerminal className="size-3.5 shrink-0 text-muted-foreground" />
        )
      }
      title={
        <EditableCardTitle value={savedName} fallback={displayTitle} onSave={renameTerminal} />
      }
      subtitle={folderName}
      subtitleHint={folderPath}
      badges={
        <div className="flex shrink-0 items-center gap-1">
          <ModelChip terminal={terminal} model={model} />
          <AgentStatusChip status={status} unread={unread} />
        </div>
      }
      actions={
        <>
          {remote ? null : (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="다른 AI 에게 넘기기"
              title="다른 AI 에게 넘기기"
              onClick={() => useDuduAdeStore.getState().setHandoffFrom(terminal.key)}
            >
              <Forward />
            </Button>
          )}
          <AgentControls terminal={terminal} model={model} />
          {remote ? null : <BoardSurfaceToggle terminal={terminal} />}
          {fitPty ? (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={remote ? DUDU_ADE_COPY.fitHostMac : DUDU_ADE_COPY.restorePreview}
              title={remote ? DUDU_ADE_COPY.fitHostMac : DUDU_ADE_COPY.restorePreview}
              onClick={() => {
                if (remote) {
                  setFitHere(false)
                  setRemoteView((view) => view + 1)
                } else {
                  setCards({ [terminal.key]: { ...geometry, fitPty: false } })
                }
              }}
            >
              <Minimize2 />
            </Button>
          ) : remote ? (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={DUDU_ADE_COPY.fitThisMac}
              title={DUDU_ADE_COPY.fitThisMac}
              onClick={() => setFitHere(true)}
            >
              <Maximize2 />
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={DUDU_ADE_COPY.openInWorkspace}
            title={DUDU_ADE_COPY.openInWorkspace}
            onClick={reveal}
          >
            <SquareArrowOutUpRight />
          </Button>
        </>
      }
    >
      <div className="flex h-full flex-col">
        {remote ? null : <BoardActivityBand paneKey={paneKeyOf(terminal)} />}
        {/* Always mounted, so the mouse fix attaches even when the pane connects later. */}
        <div ref={bodyRef} className="relative min-h-0 flex-1">
          {terminal.chat ? (
            <BoardChatLive
              worktreeId={terminal.worktreeId}
              tabId={terminal.tabId}
              sessionId={terminal.chat.sessionId}
              focused={focused}
              onScreen={onScreen}
              wide={geometry.w >= CHAT_RAIL_MIN_WIDTH}
            />
          ) : live && !streams ? (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              {DUDU_ADE_COPY.remotePaused}
            </div>
          ) : live && terminal.ptyId ? (
            // Scaled until the user resizes the card; then the PTY follows the card on release.
            // Remounting on a switch back drops the size claim, which hands the PTY back to the real pane.
            <AgentTerminalPreview
              key={remote ? remoteView : fitPty ? 'fit' : 'scaled'}
              onLinkLost={remote ? () => setFitHere(false) : undefined}
              ptyId={terminal.ptyId}
              className="h-full"
              claimPtyGrid={fitPty}
              replayRows={
                remote ? Math.min(scrollbackRows, REMOTE_CARD_HISTORY_ROWS) : scrollbackRows
              }
              scrollbackBufferRows={scrollbackRows}
              gridClaimToken={fitPty ? `${geometry.w}x${geometry.h}@${fontSize}` : undefined}
              focusOnConnect={false}
              openLinksOnClick
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              {DUDU_ADE_COPY.terminalOffline}
            </div>
          )}
          {focused ? null : (
            // Locked: wheel and pinch reach the board, nothing reaches the terminal until a click.
            <div
              data-board-terminal-locked
              className="absolute inset-0 z-10 cursor-pointer"
              title={DUDU_ADE_COPY.focusTerminal}
              onPointerDown={(event) => {
                pressAt.current = event.button === 0 ? { x: event.clientX, y: event.clientY } : null
              }}
              onPointerUp={(event) => {
                const press = pressAt.current
                pressAt.current = null
                if (press && isStationaryClick(press, { x: event.clientX, y: event.clientY })) {
                  // The first click also reaches a link under it, so a link opens without a second click.
                  void clickThroughToTerminal(
                    event.currentTarget,
                    event.clientX,
                    event.clientY
                  ).then(() => onActivate(terminal.key))
                }
              }}
            />
          )}
        </div>
      </div>
    </BoardCardFrame>
  )
})
