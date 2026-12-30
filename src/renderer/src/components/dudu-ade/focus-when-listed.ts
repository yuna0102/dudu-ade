import { placeBeside } from './board-place-beside'
import { listBoardTerminals, type BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'

const TRIES = 20

/** Moves the board to a window just opened, as soon as its card is there; `beside` is the card it is put next to. */
export async function focusWhenListed(
  isIt: (terminal: BoardTerminal) => boolean,
  beside: string | null = null
): Promise<void> {
  for (let tries = 0; tries < TRIES; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1_000))
    const { boardHostId, updateBoard } = useDuduAdeStore.getState()
    const terminals = await listBoardTerminals(boardHostId).catch(() => [])
    const found = terminals.find(isIt)
    if (found && beside) {
      const running = new Set(terminals.map((terminal) => terminal.key))
      updateBoard((board) => placeBeside(board, found.key, beside, running) ?? {})
    }
    if (found && useDuduAdeStore.getState().board.cards[found.key]) {
      useDuduAdeStore.getState().focusCard(found.key)
      return
    }
  }
}
