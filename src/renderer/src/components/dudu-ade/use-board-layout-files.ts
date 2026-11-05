import { useCallback } from 'react'
import { toast } from 'sonner'
import type { CardIdentity } from './board-identity'
import { buildLayoutSeed } from './board-layout-seed'
import { applyRestore, parseRestoreSeed } from './board-restore'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore } from './dudu-ade-store'

/** "Save layout" and "go back to the saved layout" for the active board. */
export function useBoardLayoutFiles(args: {
  identities: CardIdentity[]
  providerIds: Record<string, string>
  /** Keeps the current layout so one undo brings it back. */
  rememberLayout: () => void
}): { saveLayout: () => void; restoreLayout: () => void } {
  const { identities, providerIds, rememberLayout } = args
  const saveLayout = useCallback((): void => {
    const board = useDuduAdeStore.getState().board
    const text = JSON.stringify(
      buildLayoutSeed(board, identities, providerIds, new Date()),
      null,
      2
    )
    void window.api.shell
      .duduAdeWriteBoardLayout?.(text)
      .then((saved) => toast(saved ? DUDU_ADE_COPY.layoutSaved : DUDU_ADE_COPY.layoutSaveFailed))
      .catch(() => toast(DUDU_ADE_COPY.layoutSaveFailed))
  }, [identities, providerIds])
  const restoreLayout = useCallback((): void => {
    void window.api.shell
      .duduAdeReadBoardLayout?.()
      .then((text) => {
        const seed = text ? parseRestoreSeed(text) : null
        if (!seed) {
          toast(DUDU_ADE_COPY.layoutNone)
          return
        }
        rememberLayout()
        useDuduAdeStore.getState().updateBoard((current) => {
          const restored = applyRestore(current, seed, identities, { force: true })
          return restored ?? {}
        })
        toast(DUDU_ADE_COPY.layoutRestored)
      })
      .catch(() => toast(DUDU_ADE_COPY.layoutNone))
  }, [identities, rememberLayout])
  return { saveLayout, restoreLayout }
}
