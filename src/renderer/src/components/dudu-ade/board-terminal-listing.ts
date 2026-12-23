import { adoptHiddenTerminals } from './adopt-hidden-terminals'
import { callRuntimeRpc } from '@/runtime/runtime-rpc-client'
import { toRemoteRuntimePtyId } from '../../../../shared/remote-runtime/remote-runtime-pty-id'
import type { AgentType } from '../../../../shared/agent-status-types'
import type {
  RuntimeTerminalListResult,
  RuntimeTerminalRead,
  RuntimeTerminalSummary
} from '../../../../shared/runtime-terminal-contracts'
import { boardHostTarget, type BoardHostId } from './board-host'

const LOCAL_RUNTIME = { kind: 'local' } as const
const TERMINAL_LIST_LIMIT = 200

export type BoardTerminal = {
  /** Stable across PTY restarts: worktree, tab and leaf. */
  key: string
  handle: string
  ptyId: string | null
  title: string | null
  /** The window's own name (set by the user or the desk), without the process title fallback. */
  paneTitle: string | null
  worktreeId: string
  worktreePath: string
  branch: string
  tabId: string
  leafId: string
  connected: boolean
  lastOutputAt: number | null
  /** True when the PTY emitted bytes in the current poll window (fallback for hookless TUIs like Antigravity). */
  recentOutput?: boolean
  /** Set for a structured chat session card (no PTY). */
  chat?: { sessionId: string; agent?: AgentType }
  /** The paired Mac this terminal runs on; absent for this Mac's own. */
  hostId?: string
  /** The agent CLI the host recognized; how a paired Mac's window is known without reading its processes. */
  agentIdentity?: AgentType
}

export function boardTerminalKey(
  terminal: Pick<RuntimeTerminalSummary, 'worktreeId' | 'tabId' | 'leafId'>
): string {
  return `${terminal.worktreeId}::${terminal.tabId}::${terminal.leafId}`
}

export function toBoardTerminal(
  summary: RuntimeTerminalSummary,
  hostId: BoardHostId = null
): BoardTerminal {
  return {
    key: boardTerminalKey(summary),
    handle: summary.handle,
    // A handle changes when the host app restarts, so its card opens a new view by itself.
    ptyId: summary.ptyId && hostId ? toRemoteRuntimePtyId(summary.handle, hostId) : summary.ptyId,
    title: summary.paneTitle || summary.title,
    paneTitle: summary.paneTitle || null,
    worktreeId: summary.worktreeId,
    worktreePath: summary.worktreePath,
    branch: summary.branch,
    tabId: summary.tabId,
    leafId: summary.leafId,
    connected: summary.connected,
    lastOutputAt: summary.lastOutputAt,
    ...(hostId ? { hostId } : {}),
    ...(summary.agentIdentity ? { agentIdentity: summary.agentIdentity } : {})
  }
}

/** Every terminal of one Mac across workspaces; orphaned PTYs have no pane to show and are skipped. */
export async function listBoardTerminals(hostId: BoardHostId): Promise<BoardTerminal[]> {
  const result = await callRuntimeRpc<RuntimeTerminalListResult>(
    boardHostTarget(hostId),
    'terminal.list',
    { limit: TERMINAL_LIST_LIMIT, includeVisualLayouts: false, includePreview: false }
  )
  if (!hostId) {
    adoptHiddenTerminals(result.terminals.filter((summary) => summary.orphaned))
  }
  const seen = new Set<string>()
  const terminals: BoardTerminal[] = []
  for (const summary of result.terminals) {
    if (summary.orphaned) {
      continue
    }
    const terminal = toBoardTerminal(summary, hostId)
    if (seen.has(terminal.key)) {
      continue
    }
    seen.add(terminal.key)
    terminals.push(terminal)
  }
  return terminals
}

export const listLocalBoardTerminals = (): Promise<BoardTerminal[]> => listBoardTerminals(null)

export async function readLocalTerminalTail(
  handle: string,
  limit: number
): Promise<RuntimeTerminalRead> {
  const result = await callRuntimeRpc<{ terminal: RuntimeTerminalRead }>(
    LOCAL_RUNTIME,
    'terminal.read',
    { terminal: handle, limit }
  )
  return result.terminal
}
