import {
  BOARD_CARD_GAP,
  TERMINAL_CARD_SIZE,
  cardHeight,
  categoryFrameRect,
  overlaps,
  type BoardCardGeometry,
  type BoardLayout
} from './board-layout-state'
import { groupCardKeys, liveCardKeys } from './board-sync'

const REACH = 8

/** The free spot closest to `near`, on any side of it; null when everything around is taken. */
function freeSpotBeside(
  near: BoardCardGeometry,
  taken: readonly BoardCardGeometry[]
): BoardCardGeometry | null {
  const { w, h } = TERMINAL_CARD_SIZE
  const at = (steps: number, start: number, length: number, size: number): number =>
    steps > 0
      ? start + length + BOARD_CARD_GAP + (steps - 1) * (size + BOARD_CARD_GAP)
      : start + steps * (size + BOARD_CARD_GAP)
  const middle = { x: near.x + near.w / 2, y: near.y + cardHeight(near) / 2 }
  const steps = Array.from({ length: REACH * 2 + 1 }, (_, index) => index - REACH)
  return (
    steps
      .flatMap((right) =>
        steps.map((down) => {
          const x = at(right, near.x, near.w, w)
          const y = at(down, near.y, cardHeight(near), h)
          return { x, y, far: Math.hypot(x + w / 2 - middle.x, y + h / 2 - middle.y) }
        })
      )
      // Of two equally close spots the lower or right one reads as "next".
      .toSorted((a, b) => a.far - b.far || b.y - a.y || b.x - a.x)
      .map(({ x, y }) => ({ x, y, w, h }))
      .find((spot) => !taken.some((card) => overlaps(card, spot))) ?? null
  )
}

/** Puts a new window next to the card it belongs with, in the same area. Null when that card is not on this board. */
export function placeBeside(
  board: BoardLayout,
  key: string,
  beside: string,
  running: ReadonlySet<string>
): Partial<BoardLayout> | null {
  const live = liveCardKeys(board, running).filter((entry) => entry !== key)
  const near = board.cards[beside]
  if (!near || !live.includes(beside)) {
    return null
  }
  const area = board.categoryOf[beside] ?? null
  // Other areas are walls: a card inside their frame would look like theirs.
  const walls = groupCardKeys(board, live).flatMap(({ id, keys }) => {
    const category = board.categories.find((entry) => entry.id === id)
    return category && id !== area && (keys.length > 0 || category.rect)
      ? [
          categoryFrameRect(
            category,
            keys.map((entry) => board.cards[entry])
          )
        ]
      : []
  })
  const spot = freeSpotBeside(near, [...live.map((entry) => board.cards[entry]), ...walls])
  if (!spot) {
    return null
  }
  // The area made only for this window's own name would stay behind empty.
  const own = board.categoryOf[key]
  const leftEmpty = (id: string): boolean =>
    id === own &&
    id !== area &&
    !Object.entries(board.categoryOf).some(([entry, of]) => of === id && entry !== key)
  return {
    cards: { ...board.cards, [key]: spot },
    categoryOf: { ...board.categoryOf, [key]: area },
    categories: board.categories.filter((category) => category.rect || !leftEmpty(category.id))
  }
}
