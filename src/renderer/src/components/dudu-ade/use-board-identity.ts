import { useEffect, useMemo, useState } from 'react'
import { cardIdentities, reconcileIdentity, type CardIdentity } from './board-identity'
import { parseRestoreSeed, type RestoreSeed } from './board-restore'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import type { BoardTerminalMeta } from './use-board-terminals'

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
}): { identities: CardIdentity[]; seed: RestoreSeed | null | undefined } {
  const { terminals, meta, providerIds, loaded } = args
  // undefined while the files are being read, null when there is none or it is unreadable.
  const [seed, setSeed] = useState<RestoreSeed | null | undefined>(undefined)
  useEffect(() => {
    const shell = window.api.shell
    const read = async (
      load: (() => Promise<string | null>) | undefined
    ): Promise<RestoreSeed | null> => {
      const text = await load?.().catch(() => null)
      return text ? parseRestoreSeed(text) : null
    }
    void Promise.all([
      read(shell.duduAdeReadBoardLayout),
      read(shell.duduAdeReadBoardRestore)
    ]).then(([layout, restore]) => setSeed(chooseSeed(layout, restore)))
  }, [])
  const identities = useMemo(
    () =>
      cardIdentities(
        terminals,
        (key) => meta.get(key)?.tabName ?? null,
        seed?.chatSessions ?? {},
        providerIds
      ),
    [terminals, meta, seed, providerIds]
  )
  const board = useDuduAdeStore((state) => state.board)
  useEffect(() => {
    if (!loaded || seed === undefined) {
      return
    }
    const now = Date.now()
    // Read the store now: a sync that ran a moment ago in the same commit is already in it.
    if (!reconcileIdentity(useDuduAdeStore.getState().board, identities, seed, now)) {
      return
    }
    useDuduAdeStore
      .getState()
      .updateBoard((current) => reconcileIdentity(current, identities, seed, now) ?? {})
  }, [board, identities, seed, loaded])
  return { identities, seed }
}
