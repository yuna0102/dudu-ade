import { toast } from 'sonner'
import { revealDashboardAgent } from '@/components/dashboard/reveal-dashboard-agent'
import { callRuntimeRpc } from '@/runtime/runtime-rpc-client'
import { toRuntimeExecutionHostId } from '../../../../shared/execution-host'
import type { RuntimeTerminalCreate } from '../../../../shared/runtime-terminal-create-contract'
import { toWebTerminalSurfaceTabId } from '../../../../shared/terminal-surface-id'
import { boardHostTarget, cardHostTarget } from './board-host'
import type { BoardTerminal } from './board-terminal-listing'
import { DUDU_ADE_COPY } from './dudu-ade-copy'

/** Opens a terminal on the paired Mac, in the chosen card's folder or else the one that worked last. */
export async function createRemoteTerminal(
  hostId: string,
  terminals: readonly BoardTerminal[],
  focusedKey: string | null
): Promise<string | null> {
  const near =
    terminals.find((terminal) => terminal.key === focusedKey) ??
    [...terminals].sort((a, b) => (b.lastOutputAt ?? 0) - (a.lastOutputAt ?? 0))[0]
  if (!near) {
    toast.error(DUDU_ADE_COPY.hostNoWorkspace)
    return null
  }
  try {
    const { terminal } = await callRuntimeRpc<{ terminal: RuntimeTerminalCreate }>(
      boardHostTarget(hostId),
      'terminal.create',
      { worktree: `id:${near.worktreeId}`, presentation: 'background' }
    )
    return terminal.tabId ?? null
  } catch {
    toast.error(DUDU_ADE_COPY.hostTerminalFailed)
    return null
  }
}

export function renameRemoteTerminal(terminal: BoardTerminal, title: string | undefined): void {
  void callRuntimeRpc(cardHostTarget(terminal), 'terminal.rename', {
    terminal: terminal.handle,
    title: title ?? ''
  }).catch(() => undefined)
}

/** This Mac shows a paired Mac's tab under its own id, and only once that workspace has synced. */
export function revealRemoteTerminal(terminal: BoardTerminal, hostId: string): boolean {
  const shown = revealDashboardAgent({
    repoId: '',
    worktreeId: terminal.worktreeId,
    tabId: toWebTerminalSurfaceTabId(terminal.tabId),
    leafId: terminal.leafId,
    executionHostId: toRuntimeExecutionHostId(hostId)
  })
  if (!shown) {
    toast(DUDU_ADE_COPY.hostTabMissing)
  }
  return shown
}
