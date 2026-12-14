import { useDuduAdeStore } from './dudu-ade-store'

/** Adds decisions and shared instructions in a column right of everything on the board, then shows them. */
export function addTeamCards(): void {
  const store = useDuduAdeStore.getState()
  const cards = Object.values(store.board.cards)
  const x = cards.length > 0 ? Math.max(...cards.map((c) => c.x + c.w)) + 80 : 0
  const y = cards.length > 0 ? Math.min(...cards.map((c) => c.y)) : 0
  const first = store.addNote('decisions', { x, y })
  store.addNote('shared', { x, y: y + 440 })
  store.focusCard(first)
}
