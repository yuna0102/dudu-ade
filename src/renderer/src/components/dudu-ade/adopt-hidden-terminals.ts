import { requestBackgroundTerminalWorktreeMount } from '@/components/terminal/background-terminal-worktree-mount'
import { useAppStore } from '@/store'

const asked = new Set<string>()

/** Tabs whose program runs but whose workspace was not opened since the app started, by workspace. */
export function hiddenTabs(
  orphans: readonly { worktreeId: string; ptyId: string | null }[],
  tabsByWorktree: Readonly<Record<string, readonly { id: string; ptyId?: string | null }[]>>
): Map<string, string[]> {
  const found = new Map<string, string[]>()
  for (const { worktreeId, ptyId } of orphans) {
    const tab = ptyId ? tabsByWorktree[worktreeId]?.find((entry) => entry.ptyId === ptyId) : null
    if (tab) {
      found.set(worktreeId, [...(found.get(worktreeId) ?? []), tab.id])
    }
  }
  return found
}

/** Without a view a running window is missing from the board; opening one behind the scenes brings it back. */
export function adoptHiddenTerminals(
  orphans: readonly { worktreeId: string; ptyId: string | null }[]
): void {
  for (const [worktreeId, tabIds] of hiddenTabs(orphans, useAppStore.getState().tabsByWorktree)) {
    const fresh = tabIds.filter((id) => !asked.has(id))
    if (fresh.length > 0) {
      fresh.forEach((id) => asked.add(id))
      requestBackgroundTerminalWorktreeMount({ worktreeId, tabIds: fresh })
    }
  }
}
