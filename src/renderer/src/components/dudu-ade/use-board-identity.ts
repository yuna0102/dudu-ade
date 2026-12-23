import { useEffect, useMemo, useState } from 'react'
import { cardIdentities, reconcileIdentity, type CardIdentity } from './board-identity'
import { paneKeyOf } from './board-agent-labels'
import {
  EMPTY_LAYOUT_FILE,
  parseLayoutFile,
  seedOfBoard,
  type LayoutFile
} from './board-layout-boards'
import { parseRestoreSeed, type RestoreSeed } from './board-restore'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import type { BoardTerminalMeta } from './use-board-terminals'

const DESK_TABLE_REFRESH_MS = 60_000
/** Conversation ids arrive with the first model poll; naming before that would record titles instead of roles. */
const FIRST_NAMING_WAIT_MS = 6_000

/** The saved layout wins; the one-time restore file fills in what it does not say (chat names, aliases). */
export function chooseSeed(
  layout: RestoreSeed | null,
  restore: RestoreSeed | null
): RestoreSeed | null {
  return layout
    ? {
        ...layout,
        chatSessions: { ...restore?.chatSessions, ...layout.chatSessions },
        aliases: { ...restore?.aliases, ...layout.aliases }
      }
    : restore
}

/**
 * Keeps each window's card across restarts by name, and applies the saved layout, else the one-time restore file.
 * Runs on every change, so windows that open one by one are each handled as they appear.
 */
export function useBoardIdentity(args: {
  terminals: BoardTerminal[]
  meta: Map<string, BoardTerminalMeta>
  providerIds: Record<string, string>
  loaded: boolean
  /** False for a paired Mac's board: the files here describe this Mac's windows, so only recorded names count. */
  ownFiles: boolean
}): {
  identities: CardIdentity[]
  /** The saved layout file as it was when the app started; null when there is none. */
  savedLayout: RestoreSeed | null
  layoutText: string | null
  /** The saved layout has been read and applied, so saving can no longer lose it. */
  restored: boolean
} {
  const { terminals, meta, providerIds, loaded, ownFiles } = args
  // undefined while the files are being read, null when there is none or it is unreadable.
  const [seed, setSeed] = useState<RestoreSeed | null | undefined>(undefined)
  const [saved, setSaved] = useState<{ seed: RestoreSeed | null; text: string | null }>({
    seed: null,
    text: null
  })
  // Every board's saved layout and the one-time restore file; each board takes only its own.
  const [file, setFile] = useState<LayoutFile>(EMPTY_LAYOUT_FILE)
  const [restoreSeed, setRestoreSeed] = useState<RestoreSeed | null>(null)
  const [deskNames, setDeskNames] = useState<Record<string, string>>({})
  const [namingOpen, setNamingOpen] = useState(false)
  const [restored, setRestored] = useState(false)
  useEffect(() => {
    if (!ownFiles) {
      setSeed(null)
      return
    }
    const shell = window.api.shell
    const read = async (load: (() => Promise<string | null>) | undefined): Promise<string | null> =>
      (await load?.().catch(() => null)) ?? null
    void Promise.all([
      read(shell.duduAdeReadBoardLayout),
      read(shell.duduAdeReadBoardRestore)
    ]).then(([layoutText, restoreText]) => {
      const parsed = parseLayoutFile(layoutText)
      const layout = parsed.main
      const restore = restoreText ? parseRestoreSeed(restoreText) : null
      setFile(parsed)
      setRestoreSeed(restore)
      setSaved({ seed: layout, text: layout ? layoutText : null })
      setSeed(chooseSeed(layout, restore))
    })
  }, [ownFiles])
  useEffect(() => {
    const read = window.api.shell.duduAdeDeskSessionNames
    if (!read || !ownFiles) {
      return
    }
    const refresh = (): void =>
      void read()
        .then(setDeskNames)
        .catch(() => undefined)
    refresh()
    const interval = setInterval(refresh, DESK_TABLE_REFRESH_MS)
    return () => clearInterval(interval)
  }, [ownFiles])
  const terminalModels = useDuduAdeStore((state) => state.terminalModels)
  const hasModels = Object.keys(terminalModels).length > 0
  useEffect(() => {
    if (hasModels) {
      setNamingOpen(true)
      return
    }
    const timer = setTimeout(() => setNamingOpen(true), FIRST_NAMING_WAIT_MS)
    return () => clearTimeout(timer)
  }, [hasModels])
  const knownNames = useMemo(
    () => new Set([...(seed?.cards ?? []), ...(saved.seed?.cards ?? [])].map((card) => card.name)),
    [seed, saved.seed]
  )
  const identities = useMemo(
    () =>
      cardIdentities(
        terminals,
        (key) => meta.get(key)?.tabName ?? null,
        seed?.chatSessions ?? {},
        providerIds,
        deskNames,
        (terminal) => {
          const model = terminalModels[paneKeyOf(terminal)]
          return [model?.resumeId, model?.sessionId]
        },
        {
          startedNameOf: (terminal) => terminalModels[paneKeyOf(terminal)]?.name,
          knownNames
        }
      ),
    [terminals, meta, seed, providerIds, deskNames, terminalModels, knownNames]
  )
  const board = useDuduAdeStore((state) => state.board)
  const firstBoardId = useDuduAdeStore((state) => state.workspaces.boards[0]?.id ?? '')
  // A board added later has no saved layout yet, so nothing from another board is put on it.
  const boardSeed = useMemo(
    () =>
      seed === undefined
        ? undefined
        : chooseSeed(
            seedOfBoard(file, board.id, firstBoardId),
            board.id === firstBoardId ? restoreSeed : null
          ),
    [seed, file, board.id, firstBoardId, restoreSeed]
  )
  useEffect(() => {
    if (!loaded || boardSeed === undefined || !namingOpen) {
      return
    }
    const now = Date.now()
    const { workspaces } = useDuduAdeStore.getState()
    const otherNames = Object.assign(
      {},
      // Earlier boards win (the main board holds the names the desk gave).
      ...workspaces.boards
        .filter((b) => b.id !== workspaces.activeId)
        .toReversed()
        .map((b) => b.names ?? {})
    ) as Record<string, string>
    // Read the store now: a sync that ran a moment ago in the same commit is already in it.
    if (
      reconcileIdentity(useDuduAdeStore.getState().board, identities, boardSeed, now, otherNames)
    ) {
      useDuduAdeStore
        .getState()
        .updateBoard(
          (current) => reconcileIdentity(current, identities, boardSeed, now, otherNames) ?? {}
        )
    }
    setRestored(true)
  }, [board, identities, boardSeed, loaded, namingOpen])
  return {
    identities,
    savedLayout: saved.seed,
    layoutText: saved.text,
    restored: restored && ownFiles
  }
}
