import { useCallback, useEffect, useMemo, useRef } from 'react'
import { toast } from 'sonner'
import { paneKeyOf } from './board-agent-labels'
import {
  boardChangeKind,
  createLayoutAutoSaver,
  type LayoutAutoSaver
} from './board-layout-autosave'
import type { CardIdentity } from './board-identity'
import {
  EMPTY_LAYOUT_FILE,
  layoutFileContent,
  layoutFileText,
  parseLayoutFile,
  seedOfBoard,
  type LayoutFile
} from './board-layout-boards'
import { buildLayoutSeed, buildWindows, mergeWithPrevious } from './board-layout-seed'
import { applyRestore } from './board-restore'
import type { BoardTerminal } from './board-terminal-listing'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore } from './dudu-ade-store'
import type { BoardTerminalMeta } from './use-board-terminals'

/** Saving the board by itself, the "save layout" menu and "go back to the saved layout". */
export function useBoardLayoutFiles(args: {
  identities: CardIdentity[]
  terminals: BoardTerminal[]
  meta: Map<string, BoardTerminalMeta>
  providerIds: Record<string, string>
  layoutText: string | null
  restored: boolean
  /** Keeps the current layout so one undo brings it back. */
  rememberLayout: () => void
}): { saveLayout: () => void; restoreLayout: () => void } {
  const { identities, terminals, meta, providerIds, layoutText, restored, rememberLayout } = args
  const latest = useRef({ identities, terminals, meta, providerIds, layoutText, restored })
  latest.current = { identities, terminals, meta, providerIds, layoutText, restored }
  // What was last written (every board), so windows that closed since keep their place in the next save too.
  const previous = useRef<LayoutFile | null>(null)

  const build = useCallback((): string | null => {
    const now = latest.current
    if (!now.restored) {
      return null
    }
    const store = useDuduAdeStore.getState()
    // A save still waiting runs as the user switches Macs, when the store already holds the other Mac's boards.
    if (store.boardHostId !== null) {
      return null
    }
    const named = now.identities.filter((card) => card.name && card.key in store.board.cards)
    if (named.length === 0 && Object.keys(store.board.notes).length === 0) {
      return null
    }
    const windows = buildWindows(now.terminals, now.identities, {
      tabTitleOf: (key) => now.meta.get(key)?.tabName ?? null,
      sessionIdOf: (terminal) => {
        const model = store.terminalModels[paneKeyOf(terminal)]
        return now.providerIds[terminal.key] ?? model?.resumeId ?? model?.sessionId ?? null
      }
    })
    const seed = buildLayoutSeed(store.board, now.identities, now.providerIds, new Date(), windows)
    const liveNames = new Set(now.identities.flatMap((card) => (card.name ? [card.name] : [])))
    const file = previous.current ?? parseLayoutFile(now.layoutText)
    // A file that exists but cannot be read holds other boards; writing now would replace them with this one.
    if (!previous.current && now.layoutText && file === EMPTY_LAYOUT_FILE) {
      return null
    }
    const ids = store.workspaces.boards.map((entry) => entry.id)
    const merged = mergeWithPrevious(seed, seedOfBoard(file, store.board.id, ids[0]), liveNames)
    return layoutFileText(file, { id: store.board.id, seed: merged }, ids)
  }, [])

  const saver: LayoutAutoSaver = useMemo(
    () =>
      createLayoutAutoSaver({
        build,
        contentOf: layoutFileContent,
        write: async (text) => {
          const saved = (await window.api.shell.duduAdeWriteBoardLayout?.(text)) ?? false
          if (saved) {
            previous.current = parseLayoutFile(text)
          }
          return saved
        },
        initialContent: layoutText ? layoutFileContent(layoutText) : null
      }),
    [build, layoutText]
  )
  useEffect(() => () => saver.dispose(), [saver])

  const board = useDuduAdeStore((state) => state.board)
  const lastBoard = useRef(board)
  useEffect(() => {
    const change = boardChangeKind(lastBoard.current, board)
    lastBoard.current = board
    if (change && restored) {
      saver.notify(change)
    }
  }, [board, restored, saver])
  // A window opening or changing surface changes the file without touching the board.
  useEffect(() => {
    if (restored) {
      saver.notify('content')
    }
  }, [identities, restored, saver])

  const saveLayout = useCallback((): void => {
    void saver
      .saveNow()
      .then((saved) => toast(saved ? DUDU_ADE_COPY.layoutSaved : DUDU_ADE_COPY.layoutSaveFailed))
  }, [saver])
  const restoreLayout = useCallback((): void => {
    void window.api.shell
      .duduAdeReadBoardLayout?.()
      .then((text) => {
        const store = useDuduAdeStore.getState()
        const seed = seedOfBoard(
          parseLayoutFile(text),
          store.board.id,
          store.workspaces.boards[0]?.id ?? store.board.id
        )
        if (!seed) {
          toast(DUDU_ADE_COPY.layoutNone)
          return
        }
        rememberLayout()
        useDuduAdeStore.getState().updateBoard((current) => {
          const restoredBoard = applyRestore(current, seed, latest.current.identities, {
            force: true
          })
          return restoredBoard ?? {}
        })
        toast(DUDU_ADE_COPY.layoutRestored)
      })
      .catch(() => toast(DUDU_ADE_COPY.layoutNone))
  }, [rememberLayout])
  return { saveLayout, restoreLayout }
}
