import { useEffect, useMemo, useRef, useState } from 'react'
import type { HandoffDoc, PlanWindow, TaskPlan } from '../../../../shared/dudu-ade-task-plan'
import { useAppStore } from '@/store'
import { paneKeyOf } from './board-agent-labels'
import type { BoardTerminal } from './board-terminal-listing'
import { cardDisplayTitle } from './BoardTerminalCard'
import { useDuduAdeStore } from './dudu-ade-store'
import { relayRoster } from './relay'
import { runningAgents } from './running-agents'
import { planLocally } from './task-plan'
import {
  useBoardTerminalMeta,
  useBoardTerminals,
  type BoardTerminalMeta
} from './use-board-terminals'
import { useRemoteBoardStatus } from './use-remote-board-status'
import { useWorktreeChoices, type WorktreeChoice } from './worktree-choices'

export type TaskPlanner = {
  windows: PlanWindow[]
  /** Every open terminal, with or without an AI: a new window is placed beside one of these. */
  neighbors: PlanWindow[]
  terminals: BoardTerminal[]
  meta: Map<string, BoardTerminalMeta>
  handoffs: HandoffDoc[]
  workspaces: WorktreeChoice[]
  workspaceId: string
  setWorkspaceId: (id: string) => void
  /** A plan at once; `improve` gets the AI's better one, or null when there is none or it came too late. */
  plan: (task: string, improve: (plan: TaskPlan | null) => void) => TaskPlan
  cancel: () => void
}

const RUNNING_POLL_MS = 3_000

/** Panes whose AI process is alive. The store also keeps the last status of an AI that has exited. */
function useRunningAgents(): ReadonlySet<string> {
  const [running, setRunning] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    let live = true
    const read = (): void => {
      void (window.api.shell.duduAdeTerminalAgentModels?.() ?? Promise.resolve({}))
        .catch(() => ({}))
        .then((models) => {
          if (live) {
            const foreground = useAppStore.getState().paneForegroundAgentByPaneKey ?? {}
            setRunning(runningAgents(models, foreground))
          }
        })
    }
    read()
    const interval = setInterval(read, RUNNING_POLL_MS)
    return () => {
      live = false
      clearInterval(interval)
    }
  }, [])
  return running
}

/** The open AI windows and what is needed to suggest who should do a job; shared by the Cmd+N bar and Voice. */
export function useTaskPlanner(): TaskPlanner {
  const hostId = useDuduAdeStore((s) => s.boardHostId)
  const names = useDuduAdeStore((s) => s.board.names)
  const { terminals } = useBoardTerminals(hostId)
  const localMeta = useBoardTerminalMeta(terminals)
  const remote = useRemoteBoardStatus(hostId, terminals)
  const meta = hostId ? remote.meta : localMeta
  const workspaces = useWorktreeChoices()
  const activeId = useAppStore((s) => s.activeWorktreeId)
  const [chosen, setWorkspaceId] = useState<string | null>(null)
  const [handoffs, setHandoffs] = useState<HandoffDoc[]>([])
  const turn = useRef(0)
  useEffect(() => {
    let live = true
    void window.api.shell
      .duduAdeHandoffDocs?.()
      .then((docs) => live && setHandoffs(docs))
      .catch(() => undefined)
    return () => {
      live = false
      turn.current += 1
    }
  }, [])
  const running = useRunningAgents()
  // Only windows with an AI in them now: text sent to a plain shell would run as a command.
  const agents = useMemo(
    () =>
      terminals.filter((t) =>
        hostId
          ? Boolean(t.agentIdentity ?? remote.models[paneKeyOf(t)]?.agent)
          : Boolean(t.chat) || running.has(paneKeyOf(t))
      ),
    [terminals, hostId, remote.models, running]
  )
  const neighbors = useMemo(
    () =>
      terminals.map((t) => ({
        key: t.key,
        name: cardDisplayTitle(t, names),
        folder: t.worktreePath.split('/').pop() ?? '',
        doing: meta.get(t.key)?.note ?? ''
      })),
    [terminals, names, meta]
  )
  const windows = useMemo(() => {
    const keys = new Set(agents.map((t) => t.key))
    return neighbors.filter((window) => keys.has(window.key))
  }, [agents, neighbors])
  const workspaceId =
    [chosen, activeId].find((id) => id && workspaces.some((entry) => entry.id === id)) ??
    workspaces[0]?.id ??
    ''
  return {
    windows,
    neighbors,
    terminals: agents,
    meta,
    handoffs,
    workspaces,
    workspaceId,
    setWorkspaceId,
    cancel: () => {
      turn.current += 1
    },
    plan: (task, improve) => {
      const mine = (turn.current += 1)
      void (
        window.api.shell.duduAdePlanTask?.({
          task,
          windows,
          handoffs,
          members: relayRoster().map(({ id, good }) => ({ id, good }))
        }) ?? Promise.resolve(null)
      )
        .catch(() => null)
        .then((better) => {
          if (mine === turn.current) {
            improve(better)
          }
        })
      return planLocally(task, windows, handoffs)
    }
  }
}
