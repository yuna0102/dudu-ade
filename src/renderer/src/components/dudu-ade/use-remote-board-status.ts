import { useEffect, useMemo, useState } from 'react'
import { callRuntimeRpc } from '@/runtime/runtime-rpc-client'
import type { WorktreeStatus } from '@/lib/worktree-status'
import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import type {
  RuntimeWorktreeAgentRow,
  RuntimeWorktreePsResult
} from '../../../../shared/runtime-worktree-contracts'
import { normalizeAgentKind } from './antigravity-models'
import { agentNote } from './agent-note'
import { askOf } from './ask-of'
import { boardHostTarget, type BoardHostId } from './board-host'
import { paneKeyOf } from './board-agent-labels'
import type { BoardTerminal } from './board-terminal-listing'
import { FALLBACK_MODEL_NAME, type BoardTerminalMeta } from './use-board-terminals'

const STATUS_POLL_MS = 5_000
const WORKTREE_LIMIT = 200

type AgentRow = Pick<RuntimeWorktreeAgentRow, 'paneKey' | 'state' | 'workingMode' | 'agentType'> &
  Partial<
    Pick<
      RuntimeWorktreeAgentRow,
      'prompt' | 'toolName' | 'toolInput' | 'lastAssistantMessage' | 'stateStartedAt'
    >
  >

function rowStatus(row: AgentRow | undefined): WorktreeStatus | undefined {
  switch (row?.state) {
    case 'working':
      return row.workingMode === 'monitoring' ? 'monitoring' : 'working'
    case 'blocked':
    case 'waiting':
      return 'permission'
    case 'done':
      return 'done'
    default:
      return undefined
  }
}

/** A paired Mac's cards take status and agent from its own report; this Mac's store knows nothing of them. */
export function remoteBoardStatus(
  terminals: readonly BoardTerminal[],
  rows: readonly AgentRow[]
): { meta: Map<string, BoardTerminalMeta>; models: Record<string, TerminalAgentModel> } {
  const byPane = new Map(rows.map((row) => [row.paneKey, row]))
  const meta = new Map<string, BoardTerminalMeta>()
  const models: Record<string, TerminalAgentModel> = {}
  for (const terminal of terminals) {
    if (!terminal.hostId) {
      continue
    }
    const paneKey = paneKeyOf(terminal)
    const row = byPane.get(paneKey)
    const agent = normalizeAgentKind(terminal.agentIdentity ?? row?.agentType)
    if (agent) {
      models[paneKey] = { model: FALLBACK_MODEL_NAME[agent], effort: null, agent }
    }
    // Agents without hooks (Antigravity) report no state; their output is the only sign of work.
    const status =
      rowStatus(row) ??
      (agent && agent !== 'claude' && terminal.recentOutput ? 'working' : undefined)
    const note = agentNote(row, status)
    meta.set(terminal.key, {
      status,
      tabName: terminal.paneTitle,
      tabFound: true,
      ...(note ? { note } : {}),
      ...(askOf(row?.lastAssistantMessage) ? { asks: true } : {}),
      ...(row?.stateStartedAt ? { since: row.stateStartedAt } : {})
    })
  }
  return { meta, models }
}

export function useRemoteBoardStatus(
  hostId: BoardHostId,
  terminals: readonly BoardTerminal[]
): ReturnType<typeof remoteBoardStatus> {
  const [rows, setRows] = useState<AgentRow[]>([])
  useEffect(() => {
    if (!hostId) {
      return
    }
    let last = ''
    let busy = false
    let closed = false
    const poll = (): void => {
      if (busy || document.visibilityState === 'hidden') {
        return
      }
      busy = true
      void callRuntimeRpc<RuntimeWorktreePsResult>(boardHostTarget(hostId), 'worktree.ps', {
        limit: WORKTREE_LIMIT
      })
        .then(({ worktrees }) => {
          const next = worktrees.flatMap((worktree) =>
            (worktree.agents ?? []).map((row) => ({
              paneKey: row.paneKey,
              state: row.state,
              workingMode: row.workingMode,
              agentType: row.agentType,
              prompt: row.prompt,
              // Changes with every step; only a waiting window's question is shown.
              ...(row.state === 'working'
                ? {}
                : {
                    toolName: row.toolName,
                    toolInput: row.toolInput,
                    lastAssistantMessage: row.lastAssistantMessage
                  }),
              stateStartedAt: row.stateStartedAt
            }))
          )
          const encoded = JSON.stringify(next)
          if (!closed && encoded !== last) {
            last = encoded
            setRows(next)
          }
        })
        .catch(() => undefined)
        .finally(() => {
          busy = false
        })
    }
    poll()
    const interval = setInterval(poll, STATUS_POLL_MS)
    return () => {
      closed = true
      clearInterval(interval)
    }
  }, [hostId])
  return useMemo(() => remoteBoardStatus(terminals, rows), [terminals, rows])
}
