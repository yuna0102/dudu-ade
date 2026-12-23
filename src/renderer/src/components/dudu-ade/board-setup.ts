import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { createBoardWithWindows, type SlotChoice } from './board-create'
import { templatePlan, type BoardKind, type SlotAgent, type TemplatePlan } from './board-templates'
import { readPersistedJson, writePersistedJsonSoon } from './dudu-ade-persistence'
import { useDuduAdeStore } from './dudu-ade-store'
import type { BoardLayout } from './board-layout-state'
import { launchAgentWindow } from './launch-agent-window'
import { useWorktreeChoices, type WorktreeChoice } from './worktree-choices'

const DONE_KEY = 'dudu-ade:board-setup-done'

type SetupWindow = { name: string; agent: SlotAgent; model?: string; prompt?: string }
/** One board made ready to work: a built-in template with its windows open in one workspace. */
type SetupBoard = {
  name: string
  kind: BoardKind
  workspace: string
  /** By the template's role. */
  windows: Record<string, SetupWindow>
  /** Checkouts for the branch cards. */
  repos?: string[]
}
export type BoardSetup = { id: string; boards: SetupBoard[] }

export function parseBoardSetup(text: string | null): BoardSetup | null {
  try {
    const setup = JSON.parse(text ?? '') as Partial<BoardSetup> | null
    const good =
      typeof setup?.id === 'string' &&
      Array.isArray(setup.boards) &&
      setup.boards.every(
        (board) =>
          typeof board?.name === 'string' &&
          typeof board.workspace === 'string' &&
          !!board.windows &&
          Object.values(board.windows).every(
            (window) =>
              typeof window?.name === 'string' &&
              ['claude', 'codex', 'antigravity', 'grok'].includes(window.agent)
          )
      )
    return good ? (setup as BoardSetup) : null
  } catch {
    return null
  }
}

/** The template with the asked names, keeping web pages the board it replaces was showing. */
export function setupPlan(
  board: SetupBoard,
  repos: readonly WorktreeChoice[],
  old: BoardLayout | undefined
): TemplatePlan {
  const plan = templatePlan(
    board.kind,
    repos.map(({ id, label }) => ({ id, label }))
  )
  const pages = Object.values(old?.notes ?? {}).flatMap((note) =>
    note.kind === 'web' && note.url && !note.url.startsWith('http://localhost') ? [note.url] : []
  )
  return {
    ...plan,
    pieces: plan.pieces
      .toReversed()
      .map((piece) => {
        const url = piece.note.kind === 'web' ? pages.shift() : undefined
        return url ? { ...piece, note: { ...piece.note, url } } : piece
      })
      .toReversed(),
    slots: (plan.slots ?? []).map((slot) => ({
      ...slot,
      key: slot.key ?? slot.role,
      role: board.windows[slot.key ?? slot.role]?.name ?? slot.role
    }))
  }
}

function setUp(board: SetupBoard, workspaces: readonly WorktreeChoice[]): boolean {
  const workspace = workspaces.find((entry) => entry.path === board.workspace)
  if (!workspace) {
    return false
  }
  const store = useDuduAdeStore.getState()
  const old = store.workspaces.boards.find((entry) => entry.name === board.name)
  const repos = workspaces.filter((entry) => board.repos?.includes(entry.path))
  const plan = setupPlan(board, repos, old)
  const choices = (plan.slots ?? []).map((slot): SlotChoice => {
    const window = board.windows[slot.key ?? slot.role]
    return window
      ? {
          mode: 'new',
          agent: window.agent,
          model: window.model ?? '',
          worktreeId: workspace.id,
          prompt: window.prompt ?? slot.prompt
        }
      : { mode: 'empty' }
  })
  createBoardWithWindows({
    name: board.name,
    kind: board.kind,
    worktrees: repos.map(({ id, label }) => ({ id, label })),
    plan,
    choices,
    launch: (slot, { agent, model, worktreeId, prompt }) =>
      launchAgentWindow({ agent, model, worktreeId, name: slot.role, prompt })
  })
  if (old) {
    // What the user put there stays; only its name makes room.
    store.renameBoard(old.id, `${old.name} (이전)`)
  }
  return true
}

/** Boards asked for from outside, in a file beside this app's data; each request is carried out once. */
export function useBoardSetup(): void {
  const workspaces = useWorktreeChoices()
  const ready = useAppStore((s) => s.workspaceSessionReady)
  const some = workspaces.length > 0
  useEffect(() => {
    if (!ready || !some) {
      return
    }
    void window.api.shell
      .duduAdeReadBoardSetup?.()
      .then((text) => {
        const setup = parseBoardSetup(text)
        const done = readPersistedJson<string>(DONE_KEY, '', (value) => typeof value === 'string')
        if (!setup || setup.id === done) {
          return
        }
        writePersistedJsonSoon(DONE_KEY, setup.id, 0)
        useDuduAdeStore.getState().setBoardHost(null)
        for (const board of setup.boards) {
          setUp(board, workspaces)
        }
        useDuduAdeStore.getState().openPanel('board')
      })
      .catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the workspaces are known
  }, [ready, some])
}
