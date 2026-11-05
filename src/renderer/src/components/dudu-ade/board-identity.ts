import { isTerminalCardKey, type BoardLayout } from './board-layout-state'
import { rekeyBoardCard } from './board-links'
import { applyRestore, type RestoreSeed } from './board-restore'
import type { BoardTerminal } from './board-terminal-listing'

/** A live terminal or chat card and the window name it goes by; null when it has no stable name. */
export type CardIdentity = { key: string; name: string | null }

const DAY_MS = 24 * 60 * 60 * 1000
/** A card key unnamed and dead this long is forgotten; named ones wait for their window to come back. */
export const DEAD_CARD_TTL_MS = 30 * DAY_MS

/**
 * Names cards by window: a terminal by its pane title, else its tab's own title; a chat by the restore
 * file's conversation table, else the title the user gave it. Generated titles change, so they are never used.
 */
export function cardIdentities(
  terminals: readonly BoardTerminal[],
  tabNameOf: (key: string) => string | null,
  chatNames: Readonly<Record<string, string>>,
  providerIds: Readonly<Record<string, string>>
): CardIdentity[] {
  return terminals.map((terminal) => {
    const raw = terminal.chat
      ? (chatNames[providerIds[terminal.key] ?? ''] ?? tabNameOf(terminal.key))
      : (terminal.paneTitle ?? tabNameOf(terminal.key))
    return { key: terminal.key, name: raw?.trim() || null }
  })
}

/** Removes every trace of a card key from the board. */
export function dropCard(board: BoardLayout, key: string): BoardLayout {
  const { [key]: _card, ...cards } = board.cards
  const { [key]: _category, ...categoryOf } = board.categoryOf
  const { [key]: _panel, ...assetPanels } = board.assetPanels
  const { [key]: _name, ...names } = board.names ?? {}
  const { [key]: _seen, ...seenAt } = board.seenAt ?? {}
  return {
    ...board,
    cards,
    categoryOf,
    assetPanels,
    hiddenKeys: board.hiddenKeys.filter((hidden) => hidden !== key),
    links: board.links.filter((link) => link.from !== key && link.to !== key),
    ...(board.names ? { names } : {}),
    ...(board.seenAt ? { seenAt } : {})
  }
}

/**
 * A window that came back under a new key takes the place of the old card with the same name: position,
 * size, pin, area, links, asset panel. Only an unambiguous name moves anything: one live window has it,
 * and one old key is the newest to carry it.
 */
export function adoptByName(
  board: BoardLayout,
  live: readonly CardIdentity[],
  now: number
): BoardLayout {
  const liveKeys = new Set(live.map((card) => card.key))
  const liveCount = new Map<string, number>()
  for (const card of live) {
    if (card.name) {
      liveCount.set(card.name, (liveCount.get(card.name) ?? 0) + 1)
    }
  }
  let next = board
  for (const card of live) {
    // A recorded name means the card was here before; only a new key may take an old place.
    if (!card.name || next.names?.[card.key] !== undefined || liveCount.get(card.name) !== 1) {
      continue
    }
    const names = next.names ?? {}
    const old = Object.keys(names).filter(
      (key) => names[key] === card.name && !liveKeys.has(key) && key in next.cards
    )
    const seen = (key: string): number => next.seenAt?.[key] ?? 0
    const newest = Math.max(...old.map(seen))
    const best = old.filter((key) => seen(key) === newest)
    if (old.length === 0 || best.length !== 1) {
      continue
    }
    next = rekeyBoardCard(next, best[0], card.key)
    for (const stale of old.filter((key) => key !== best[0])) {
      next = dropCard(next, stale)
    }
    next = {
      ...next,
      names: { ...next.names, [card.key]: card.name },
      seenAt: { ...next.seenAt, [card.key]: now }
    }
  }
  return next
}

/** Remembers each placed live card's name, and when it was last seen (refreshed daily to spare storage). */
export function recordIdentities(
  board: BoardLayout,
  live: readonly CardIdentity[],
  now: number
): BoardLayout {
  let names = board.names
  let seenAt = board.seenAt
  let changed = false
  for (const card of live) {
    if (!(card.key in board.cards)) {
      continue
    }
    if (card.name && names?.[card.key] !== card.name) {
      names = { ...names, [card.key]: card.name }
      changed = true
    }
    const seen = seenAt?.[card.key]
    if (seen === undefined || now - seen > DAY_MS) {
      seenAt = { ...seenAt, [card.key]: now }
      changed = true
    }
  }
  return changed ? { ...board, ...(names ? { names } : {}), ...(seenAt ? { seenAt } : {}) } : board
}

/**
 * Old terminal and chat cards with no name are forgotten after thirty days dead. The clock starts the
 * first time a card is seen dead. Named cards stay for their window; assets and notes are never touched.
 */
export function pruneDeadCards(
  board: BoardLayout,
  liveKeys: ReadonlySet<string>,
  now: number
): BoardLayout {
  let next = board
  let stamped = board.seenAt
  for (const key of Object.keys(board.cards)) {
    if (!isTerminalCardKey(key) || liveKeys.has(key)) {
      continue
    }
    const seen = stamped?.[key]
    if (seen === undefined) {
      stamped = { ...stamped, [key]: now }
    } else if (board.names?.[key] === undefined && now - seen > DEAD_CARD_TTL_MS) {
      next = dropCard(next, key)
    }
  }
  return stamped === board.seenAt ? next : { ...next, seenAt: { ...stamped, ...next.seenAt } }
}

/** Auto areas a restore or adoption emptied would stay as blank frames; drawn areas (with a rect) stay. */
export function dropEmptiedAreas(before: BoardLayout, after: BoardLayout): BoardLayout {
  const members = (board: BoardLayout, id: string): number =>
    Object.values(board.categoryOf).filter((value) => value === id).length
  const gone = after.categories.filter(
    (category) =>
      !category.rect && members(before, category.id) > 0 && members(after, category.id) === 0
  )
  return gone.length === 0
    ? after
    : {
        ...after,
        categories: after.categories.filter((category) => !gone.includes(category))
      }
}

/**
 * One pass over the board: windows take back their old places, the restore file fills what is left, names and
 * sightings are recorded, and old unnamed cards are dropped. Returns null when nothing changed, so it can run on every update.
 */
export function reconcileIdentity(
  board: BoardLayout,
  live: readonly CardIdentity[],
  seed: RestoreSeed | null,
  now: number
): BoardLayout | null {
  let next = adoptByName(board, live, now)
  const restored = seed ? applyRestore(next, seed, live) : null
  next = restored ?? next
  next = recordIdentities(next, live, now)
  next = pruneDeadCards(next, new Set(live.map((card) => card.key)), now)
  next = dropEmptiedAreas(board, next)
  return next === board ? null : next
}
