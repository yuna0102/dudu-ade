import { useEffect } from 'react'
import { paneKeyOf } from './board-agent-labels'
import type { CardIdentity } from './board-identity'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'

/** A new terminal that never shows up within this time gives up its place. */
export const SLOT_WAIT_MS = 60_000

/**
 * Publishes the named windows for the new-board dialog, and moves each terminal opened for a window place onto
 * that place once the runtime lists it.
 */
export function useBoardSlotFill(args: {
  terminals: BoardTerminal[]
  identities: CardIdentity[]
  refresh: () => void
}): void {
  const { terminals, identities, refresh } = args
  const terminalModels = useDuduAdeStore((state) => state.terminalModels)
  useEffect(() => {
    const byKey = new Map(terminals.map((terminal) => [terminal.key, terminal]))
    useDuduAdeStore.getState().setLiveWindows(
      identities.flatMap((card) => {
        const terminal = byKey.get(card.key)
        return card.name && terminal
          ? [
              {
                key: card.key,
                name: card.name,
                model: terminalModels[paneKeyOf(terminal)]?.model ?? null
              }
            ]
          : []
      })
    )
  }, [identities, terminals, terminalModels])

  const pending = useDuduAdeStore((state) => state.board.pendingSlots)
  useEffect(() => {
    if (!pending || pending.length === 0) {
      return
    }
    const store = useDuduAdeStore.getState()
    const now = Date.now()
    const remaining = pending.filter((slot) => {
      const terminal = terminals.find((entry) => entry.tabId === slot.tabId)
      if (terminal) {
        store.showTerminal(terminal.key, slot.at)
        if (slot.categoryId) {
          store.assignCategory([terminal.key], slot.categoryId)
        }
        return false
      }
      return now - slot.since < SLOT_WAIT_MS
    })
    if (remaining.length !== pending.length) {
      store.updateBoard(() => ({ pendingSlots: remaining }))
      return
    }
    const poll = setInterval(refresh, 700)
    return () => clearInterval(poll)
  }, [pending, terminals, refresh])
}
