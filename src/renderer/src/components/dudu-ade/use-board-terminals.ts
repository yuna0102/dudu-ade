import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAppStore } from '@/store'
import {
  resolveTerminalTabActivityStatus,
  terminalTabHasUnreadActivity,
  type TerminalTabActivityStatus
} from '@/components/tab-bar/terminal-tab-activity-status'
import type { BoardHostId } from './board-host'
import { agentNote } from './agent-note'
import { askOf } from './ask-of'
import { listBoardTerminals, type BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import { normalizeAgentKind } from './antigravity-models'
import type {
  TerminalAgentModel,
  TerminalHandoff
} from '../../../../shared/dudu-ade-terminal-models'

const BOARD_REFRESH_MS = 5_000
/** Slightly over BOARD_REFRESH_MS so a streaming non-Claude TUI (e.g. Antigravity without hooks) stays working across polls. */
const LIVE_OUTPUT_WINDOW_MS = 6_500

export function hasRecentAgentOutput(lastOutputAt: number | null, now = Date.now()): boolean {
  return lastOutputAt !== null && now - lastOutputAt < LIVE_OUTPUT_WINDOW_MS
}

/** Polls the board's Mac while the board is open; structural changes only (output streams through each card). */
export function useBoardTerminals(hostId: BoardHostId): {
  terminals: BoardTerminal[]
  loaded: boolean
  /** A paired Mac did not answer the last poll; its cards stay as last seen. */
  unreachable: boolean
  refresh: () => void
} {
  const [terminals, setTerminals] = useState<BoardTerminal[]>([])
  const [loaded, setLoaded] = useState(false)
  const [unreachable, setUnreachable] = useState(false)
  const lastOutput = useRef<ReadonlyMap<string, number | null> | null>(null)
  const inFlight = useRef(false)
  const refresh = useCallback(() => {
    if (hostId && inFlight.current) {
      return
    }
    inFlight.current = true
    void listBoardTerminals(hostId)
      .then((raw) => {
        const now = Date.now()
        const before = lastOutput.current
        const next = raw.map((terminal) => ({
          ...terminal,
          // Two Macs' clocks differ, so a paired one is compared with its own previous answer.
          recentOutput: hostId
            ? before?.has(terminal.key) === true &&
              before.get(terminal.key) !== terminal.lastOutputAt
            : hasRecentAgentOutput(terminal.lastOutputAt, now)
        }))
        lastOutput.current = new Map(raw.map((entry) => [entry.key, entry.lastOutputAt]))
        setTerminals((current) => (sameTerminals(current, next) ? current : next))
        setUnreachable(false)
        setLoaded(true)
      })
      // No answer from a paired Mac is a lost link, never an empty board: nothing may be tidied away on it.
      .catch(() => (hostId ? setUnreachable(true) : setLoaded(true)))
      .finally(() => {
        inFlight.current = false
      })
  }, [hostId])
  useEffect(() => {
    refresh()
    const interval = setInterval(refresh, BOARD_REFRESH_MS)
    return () => clearInterval(interval)
  }, [refresh])
  return { terminals, loaded, unreachable, refresh }
}

function sameTerminals(a: BoardTerminal[], b: BoardTerminal[]): boolean {
  return (
    a.length === b.length &&
    a.every((terminal, index) => {
      const other = b[index]
      return (
        terminal.key === other.key &&
        terminal.ptyId === other.ptyId &&
        terminal.title === other.title &&
        terminal.connected === other.connected &&
        terminal.recentOutput === other.recentOutput &&
        terminal.agentIdentity === other.agentIdentity
      )
    })
  )
}

export type BoardTerminalMeta = {
  status: TerminalTabActivityStatus | undefined
  /** The tab's own name when the user gave it one (auto-category source). */
  tabName: string | null
  /** False until the tab shows up in the app store (startup), so auto-classify waits for it. */
  tabFound: boolean
  /** The window finished (or rang) and was not looked at; read through the app's own unread markers. */
  unread?: boolean
  /** What the window asks, does or finished with, in one line. */
  note?: string
  /** Its last words ask the user something. */
  asks?: boolean
  /** When it entered this status, on its own Mac's clock. */
  since?: number
}

/** Tab status and name per terminal, read as one string so unrelated store updates do not repaint the board. */
export function useBoardTerminalMeta(
  terminals: readonly BoardTerminal[]
): Map<string, BoardTerminalMeta> {
  const models = useDuduAdeStore((s) => s.terminalModels)
  const encoded = useAppStore((s) =>
    terminals
      .map((terminal) => {
        const tab = s.tabsByWorktree[terminal.worktreeId]?.find(
          (entry) => entry.id === terminal.tabId
        )
        if (!tab) {
          return `${terminal.key}\u00010\u0001\u0001`
        }
        let status = resolveTerminalTabActivityStatus({
          tab,
          agentStatusByPaneKey: s.agentStatusByPaneKey,
          agentStatusEpoch: s.agentStatusEpoch,
          runtimePaneTitlesByTabId: s.runtimePaneTitlesByTabId,
          ptyIdsByTabId: s.ptyIdsByTabId,
          terminalLayout: s.terminalLayoutsByTabId?.[tab.id]
        })
        const paneKey = `${terminal.tabId}:${terminal.leafId}`
        const fg = s.paneForegroundAgentByPaneKey?.[paneKey]
        const entry = s.agentStatusByPaneKey?.[paneKey]
        const agent = models[paneKey]?.agent ?? normalizeAgentKind(fg?.agent)
        const hooklessNonClaude =
          agent !== null && agent !== 'claude' && !fg?.shellForeground && !entry
        if (
          hooklessNonClaude &&
          status !== 'working' &&
          status !== 'permission' &&
          status !== 'monitoring' &&
          terminal.recentOutput
        ) {
          status = 'working'
        }
        // Claude's hooks may not reach this app, so its session log fills in what it said.
        const reply = entry?.lastAssistantMessage ? undefined : models[paneKey]?.reply
        const said = reply ? { ...entry, lastAssistantMessage: reply.text } : entry
        const unread = terminalTabHasUnreadActivity({
          terminalTabId: tab.id,
          unreadTerminalTabs: s.unreadTerminalTabs,
          unreadAgentCompletionPanes: s.unreadAgentCompletionPanes
        })
        return `${terminal.key}\u00011\u0001${status}\u0001${tab.customTitle ?? ''}\u0001${unread ? 1 : 0}\u0001${agentNote(said, status)}\u0001${entry?.stateStartedAt ?? (reply?.at || '')}\u0001${askOf(said?.lastAssistantMessage) ? 1 : 0}`
      })
      .join('\u0002')
  )
  return useMemo(() => {
    const meta = new Map<string, BoardTerminalMeta>()
    for (const row of encoded ? encoded.split('\u0002') : []) {
      const [key, found, status, tabName, unread, note, since, asks] = row.split('\u0001')
      meta.set(key, {
        status: (status || undefined) as TerminalTabActivityStatus | undefined,
        tabName: tabName || null,
        tabFound: found === '1',
        unread: unread === '1',
        ...(note ? { note } : {}),
        ...(since ? { since: Number(since) } : {}),
        ...(asks === '1' ? { asks: true } : {})
      })
    }
    return meta
  }, [encoded])
}

const MODEL_POLL_MS = 5_000

export const FALLBACK_MODEL_NAME = {
  claude: 'Claude',
  antigravity: 'Antigravity',
  codex: 'Codex',
  grok: 'Grok'
} as const

/** Fills in panes Orca's runtime already knows (e.g. Antigravity/Codex foreground panes) without overriding process reads. */
function mergeRuntimeAgentModels(
  fromProcess: Record<string, TerminalAgentModel>
): Record<string, TerminalAgentModel> {
  const appState = useAppStore.getState()
  const fgByPane = appState.paneForegroundAgentByPaneKey ?? {}
  const merged: Record<string, TerminalAgentModel> = { ...fromProcess }
  for (const [paneKey, entry] of Object.entries(appState.agentStatusByPaneKey ?? {})) {
    // Once a pane returns to its shell, never keep stale hook agent identity that would send slash commands to a shell.
    if (fgByPane[paneKey]?.shellForeground) {
      continue
    }
    const agent = normalizeAgentKind(entry?.agentType)
    const runtimeModel = entry?.model?.trim() || null
    const existing = merged[paneKey]
    if (existing) {
      if (!existing.agent && agent) {
        merged[paneKey] = { ...existing, agent }
      }
      if ((!existing.model || existing.model === 'Antigravity') && runtimeModel) {
        merged[paneKey] = { ...merged[paneKey], model: runtimeModel }
      }
    } else if (agent || runtimeModel) {
      merged[paneKey] = {
        model: runtimeModel ?? (agent ? FALLBACK_MODEL_NAME[agent] : null),
        effort: null,
        ...(agent ? { agent } : {})
      }
    }
  }
  for (const [paneKey, fg] of Object.entries(fgByPane)) {
    if (!fg || fg.shellForeground || !fg.agent) {
      continue
    }
    const agent = normalizeAgentKind(fg.agent)
    if (!agent) {
      continue
    }
    const existing = merged[paneKey]
    if (!existing) {
      merged[paneKey] = { model: FALLBACK_MODEL_NAME[agent], effort: null, agent }
    } else if (!existing.agent) {
      merged[paneKey] = { ...existing, agent }
    }
  }
  return merged
}

/** Polls running agent models (Claude, Antigravity, Codex, Grok) per pane while the app runs. */
export function useTerminalModelPoller(): void {
  useEffect(() => {
    const read = window.api.shell.duduAdeTerminalAgentModels
    if (!read) {
      return
    }
    let last = ''
    const poll = (): void => {
      void read()
        .then((models) => {
          const combined = mergeRuntimeAgentModels(models)
          const encoded = JSON.stringify(combined)
          if (encoded !== last) {
            last = encoded
            useDuduAdeStore.getState().setTerminalModels(combined)
          }
        })
        .catch(() => undefined)
    }
    poll()
    const interval = setInterval(poll, MODEL_POLL_MS)
    return () => clearInterval(interval)
  }, [])
}

const HANDOFF_POLL_MS = 1_000
const HANDOFF_SHOW_MS = 4_000

/** Terminal-to-terminal sends of the last few seconds, as card keys; the host keeps them in memory only. */
export function useBoardHandoffFlows(
  terminals: BoardTerminal[],
  enabled: boolean
): { from: string; to: string }[] {
  const [handoffs, setHandoffs] = useState<TerminalHandoff[]>([])
  useEffect(() => {
    const read = window.api.shell.duduAdeTerminalHandoffs
    if (!read || !enabled) {
      return
    }
    let last = ''
    const poll = (): void => {
      void read()
        .then((all) => {
          const now = Date.now()
          const shown = all.filter((handoff) => now - handoff.at < HANDOFF_SHOW_MS)
          const encoded = JSON.stringify(shown)
          if (encoded !== last) {
            last = encoded
            setHandoffs(shown)
          }
        })
        .catch(() => undefined)
    }
    poll()
    const interval = setInterval(poll, HANDOFF_POLL_MS)
    return () => clearInterval(interval)
  }, [enabled])
  return useMemo(() => handoffFlows(handoffs, terminals), [handoffs, terminals])
}

export function handoffFlows(
  handoffs: TerminalHandoff[],
  terminals: BoardTerminal[]
): { from: string; to: string }[] {
  const keyOf = new Map(terminals.map((terminal) => [terminal.handle, terminal.key]))
  const flows = new Map<string, { from: string; to: string }>()
  for (const handoff of handoffs) {
    const from = keyOf.get(handoff.from)
    const to = keyOf.get(handoff.to)
    if (from && to && from !== to) {
      flows.set(`${from}>${to}`, { from, to })
    }
  }
  return [...flows.values()]
}
