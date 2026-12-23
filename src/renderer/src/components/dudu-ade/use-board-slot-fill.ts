import { useEffect } from 'react'
import { paneKeyOf } from './board-agent-labels'
import type { CardIdentity } from './board-identity'
import type { BoardTerminal } from './board-terminal-listing'
import { boardTerminalTitle } from './BoardTerminalCard'
import { useDuduAdeStore } from './dudu-ade-store'
import { addHandoffLink } from './handoff-actions'
import type { LiveWindow } from './dudu-ade-store-types'

/** Every open window with the name the user knows it by; a name two windows share gets the window title added. */
export function liveWindowList(
  windows: { key: string; name: string | null; title: string; model: string | null }[]
): LiveWindow[] {
  const shown = windows.map((window) => ({ ...window, label: window.name ?? window.title }))
  const count = new Map<string, number>()
  for (const window of shown) {
    count.set(window.label, (count.get(window.label) ?? 0) + 1)
  }
  return shown
    .map((window) => ({
      key: window.key,
      model: window.model,
      name:
        (count.get(window.label) ?? 0) > 1 && window.title !== window.label
          ? `${window.label} (${window.title})`
          : window.label
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
}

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
  /** False on a paired Mac's board, whose windows this Mac cannot open or fill. */
  enabled: boolean
}): void {
  const { terminals, identities, refresh, enabled } = args
  const terminalModels = useDuduAdeStore((state) => state.terminalModels)
  const boards = useDuduAdeStore((state) => state.workspaces.boards)
  const activeId = useDuduAdeStore((state) => state.workspaces.activeId)
  useEffect(() => {
    if (!enabled) {
      return
    }
    // Role names the boards recorded win over tab names, which every pane of a split tab shares.
    const recorded = Object.assign(
      {},
      // Earlier boards win among the others, as in use-board-identity.
      ...boards
        .filter((board) => board.id !== activeId)
        .toReversed()
        .map((board) => board.names ?? {}),
      boards.find((board) => board.id === activeId)?.names ?? {}
    ) as Record<string, string>
    const identityName = new Map(identities.map((card) => [card.key, card.name]))
    useDuduAdeStore.getState().setLiveWindows(
      liveWindowList(
        terminals.map((terminal) => ({
          key: terminal.key,
          name: recorded[terminal.key] ?? identityName.get(terminal.key) ?? null,
          title: boardTerminalTitle(terminal),
          model: terminalModels[paneKeyOf(terminal)]?.model ?? null
        }))
      )
    )
  }, [enabled, identities, terminals, terminalModels, boards, activeId])

  const pending = useDuduAdeStore((state) => state.board.pendingSlots)
  useEffect(() => {
    if (!enabled || !pending || pending.length === 0) {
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
        if (slot.link) {
          addHandoffLink(slot.link.from, terminal.key, slot.link.label)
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
  }, [enabled, pending, terminals, refresh])
}
