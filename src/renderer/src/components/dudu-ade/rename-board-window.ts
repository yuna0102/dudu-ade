import { callRuntimeRpc } from '@/runtime/runtime-rpc-client'
import { renameStructuredChatTab } from '@/runtime/structured-chat-rename'
import { useAppStore } from '@/store'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import { renameRemoteTerminal } from './remote-board-actions'

/** Renames a window whatever agent runs in it: its board cards, then its own tab or split pane. */
export function renameBoardWindow(terminal: BoardTerminal, title: string | undefined): void {
  useDuduAdeStore.getState().renameCard(terminal.key, title)
  if (terminal.hostId) {
    renameRemoteTerminal(terminal, title)
    return
  }
  const app = useAppStore.getState()
  if (terminal.chat) {
    const tab = app.unifiedTabsByWorktree[terminal.worktreeId]?.find(
      (entry) => entry.id === terminal.tabId
    )
    if (tab && title) {
      void renameStructuredChatTab(useAppStore.getState, tab, title, undefined, () => undefined)
    }
    return
  }
  const shown = title ?? useDuduAdeStore.getState().board.names?.[terminal.key] ?? null
  const isSplit = app.terminalLayoutsByTabId[terminal.tabId]?.root?.type === 'split'
  if (!isSplit) {
    app.setTabCustomTitle(terminal.tabId, shown)
  }
  // A pane title hides the tab's, so one that exists has to follow; a split pane has only its own.
  if (isSplit || terminal.paneTitle) {
    void callRuntimeRpc({ kind: 'local' }, 'terminal.setPaneTitle', {
      terminal: terminal.handle,
      title: shown
    }).catch(() => undefined)
  }
}
