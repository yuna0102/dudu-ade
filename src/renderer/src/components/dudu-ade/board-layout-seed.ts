import type { BoardCardGeometry, BoardLayout, BoardNote } from './board-layout-state'
import { isTerminalCardKey } from './board-layout-state'
import type { CardIdentity } from './board-identity'

/**
 * The board as a restore file, by window name: what "save layout" writes and what restoring reads back.
 * A name two live windows share cannot be told apart later, so those cards are left out.
 */
export function buildLayoutSeed(
  board: BoardLayout,
  live: readonly CardIdentity[],
  providerIds: Readonly<Record<string, string>>,
  now: Date
): Record<string, unknown> {
  const count = new Map<string, number>()
  for (const card of live) {
    if (card.name) {
      count.set(card.name, (count.get(card.name) ?? 0) + 1)
    }
  }
  const hidden = new Set(board.hiddenKeys)
  const named = live.filter(
    (card): card is { key: string; name: string } =>
      card.name !== null &&
      count.get(card.name) === 1 &&
      card.key in board.cards &&
      !hidden.has(card.key)
  )
  const nameOf = new Map(named.map((card) => [card.key, card.name]))
  const areaName = (key: string): string | null =>
    board.categories.find((category) => category.id === board.categoryOf[key])?.name ?? null
  const plain = ({ placed: _placed, ...geometry }: BoardCardGeometry): BoardCardGeometry => geometry
  const noteKeys = Object.keys(board.notes).filter((key) => key in board.cards)
  return {
    version: 1,
    source: `board-layout ${now.toISOString()}`,
    boardName: board.name,
    viewport: board.viewport,
    chatSessions: Object.fromEntries(
      named.flatMap((card) => (providerIds[card.key] ? [[providerIds[card.key], card.name]] : []))
    ),
    aliases: {},
    cards: named
      .filter((card) => isTerminalCardKey(card.key))
      .map((card) => ({
        name: card.name,
        geometry: plain(board.cards[card.key]),
        area: areaName(card.key)
      })),
    links: board.links.flatMap((link) => {
      const from = nameOf.get(link.from)
      const to = nameOf.get(link.to)
      return from && to ? [{ from, to, label: link.label ?? null }] : []
    }),
    areas: board.categories.flatMap((category) =>
      category.rect ? [{ name: category.name, color: category.color, rect: category.rect }] : []
    ),
    notes: Object.fromEntries(noteKeys.map((key): [string, BoardNote] => [key, board.notes[key]])),
    noteCards: Object.fromEntries(noteKeys.map((key) => [key, plain(board.cards[key])]))
  }
}
