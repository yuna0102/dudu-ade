import { useEffect, useRef } from 'react'
import { useAppStore } from '@/store'
import type { WorktreeNavHistoryEntry } from '@/store/slices/worktree-nav-history'
import type { DuduPanelNavEntry } from '../../../../shared/dudu-ade-nav-entry'
import { useDuduAdeStore } from './dudu-ade-store'

const panelEntry = (entry: WorktreeNavHistoryEntry | undefined): DuduPanelNavEntry | null =>
  typeof entry === 'object' && entry.kind === 'dudu-panel' ? entry : null

const show = (entry: DuduPanelNavEntry): void =>
  entry.panel === 'agents'
    ? useDuduAdeStore.getState().openAgents(entry.agentsTab)
    : useDuduAdeStore.getState().openPanel(entry.panel)

/** Where closing a panel leads: the board leaves for the workspace, the others return to the panel seen before. */
function leavePanel(closed: DuduPanelNavEntry): void {
  const { worktreeNavHistory: history, worktreeNavHistoryIndex: index } = useAppStore.getState()
  let next = index - 1
  while (closed.panel === 'board' && next >= 0 && panelEntry(history[next])) {
    next -= 1
  }
  useAppStore.setState({ worktreeNavHistoryIndex: next })
  const before = panelEntry(history[next])
  if (before) {
    show(before)
  }
}

/**
 * Puts the board, Brain and agents panels in the app's back and forward history. Navigating elsewhere hands the
 * screen over, and closing that page (settings, skills) comes back to the panel it was opened from.
 */
export function usePanelHistory(): void {
  const panel = useDuduAdeStore((s) => s.panel)
  const agentsTab = useDuduAdeStore((s) => s.agentsTab)
  const view = useAppStore((s) => s.activeView)
  const worktreeId = useAppStore((s) => s.activeWorktreeId)
  const entry = useAppStore((s) => s.worktreeNavHistory[s.worktreeNavHistoryIndex])
  const previous = useRef({ panel, agentsTab, view, worktreeId, entry })
  const handedOver = useRef(false)
  useEffect(() => {
    const before = previous.current
    previous.current = { panel, agentsTab, view, worktreeId, entry }
    const moved = before.view !== view || before.worktreeId !== worktreeId
    const current = panelEntry(entry)
    if (panel) {
      const opened =
        before.panel !== panel || (panel === 'agents' && before.agentsTab !== agentsTab)
      if (opened) {
        handedOver.current = false
        useAppStore.getState().recordViewVisit({ kind: 'dudu-panel', panel, agentsTab })
      } else if (moved || (before.entry !== entry && !current)) {
        handedOver.current = true
        useDuduAdeStore.getState().closePanel()
      }
      return
    }
    if (before.panel && !handedOver.current && current) {
      leavePanel(current)
    } else if (!before.panel && before.view !== view && view === 'terminal' && current) {
      show(current)
    }
  }, [panel, agentsTab, view, worktreeId, entry])
}
