import { listBoardTerminals, type BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'

const TRIES = 20

/** Moves the board to a window just opened, as soon as its card is there. */
export async function focusWhenListed(isIt: (terminal: BoardTerminal) => boolean): Promise<void> {
  for (let tries = 0; tries < TRIES; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1_000))
    const { boardHostId } = useDuduAdeStore.getState()
    const found = (await listBoardTerminals(boardHostId).catch(() => [])).find(isIt)
    if (found && useDuduAdeStore.getState().board.cards[found.key]) {
      useDuduAdeStore.getState().focusCard(found.key)
      return
    }
  }
}
