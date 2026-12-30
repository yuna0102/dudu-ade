import { isTerminalCardKey, type BoardLayout, type BoardLink } from './board-layout-state'
import { rekeyBoardCard } from './board-links'
import { linkFingerprint, migrateLinkFingerprints } from './board-link-rule'
import { applyRestore, type RestoreSeed } from './board-restore'
import type { BoardTerminal } from './board-terminal-listing'

/** A live terminal or chat card and the window name it goes by; null when it has no stable name. */
export type CardIdentity = {
  key: string
  name: string | null
  /** The name came from the desk's conversation table, so it corrects whatever was recorded before. */
  fromDesk?: boolean
}

const DAY_MS = 24 * 60 * 60 * 1000
/** A card key unnamed and dead this long is forgotten; named ones wait for their window to come back. */
export const DEAD_CARD_TTL_MS = 30 * DAY_MS

const GENERIC_NAME = /^Terminal\s+\d+$/i

/** A title without the status mark an agent puts in front of it ("◑ 헤드" is 헤드). */
export function stripStatusMark(title: string | null | undefined): string | null {
  return title?.replace(/^[^\p{L}\p{N}]+/u, '').trim() || null
}

/**
 * Names cards by window. The conversation is the steadiest: the desk's table says which role it is, and an
 * agent can overwrite a title but not that. Then the pane title, then the tab's own title. A chat also goes by
 * the restore file's conversation table. Marks an agent adds in front of a title are dropped. A window with no
 * name of its own goes by the name it was started with, or by its title when that is a name the saved layout knows;
 * other generated titles change, so they are never used.
 */
export function cardIdentities(
  terminals: readonly BoardTerminal[],
  tabNameOf: (key: string) => string | null,
  chatNames: Readonly<Record<string, string>>,
  providerIds: Readonly<Record<string, string>>,
  deskNames: Readonly<Record<string, string>> = {},
  sessionIdsOf: (terminal: BoardTerminal) => readonly (string | undefined)[] = () => [],
  fallback: {
    startedNameOf?: (terminal: BoardTerminal) => string | undefined
    knownNames?: ReadonlySet<string>
  } = {}
): CardIdentity[] {
  return terminals.map((terminal) => {
    const sessions = terminal.chat ? [providerIds[terminal.key]] : sessionIdsOf(terminal)
    const desk = sessions.flatMap((id) => (id && deskNames[id] ? [deskNames[id]] : []))[0]
    if (desk) {
      return { key: terminal.key, name: desk, fromDesk: true }
    }
    if (terminal.chat) {
      const raw = chatNames[providerIds[terminal.key] ?? ''] ?? tabNameOf(terminal.key)
      return { key: terminal.key, name: raw?.trim() || null }
    }
    const title = stripStatusMark(terminal.title)
    const name =
      stripStatusMark(terminal.paneTitle) ??
      stripStatusMark(tabNameOf(terminal.key)) ??
      stripStatusMark(fallback.startedNameOf?.(terminal)) ??
      (title && fallback.knownNames?.has(title) ? title : null)
    return { key: terminal.key, name }
  })
}

/** Removes every trace of a card key from the board. */
export function dropCard(board: BoardLayout, key: string): BoardLayout {
  const { [key]: _card, ...cards } = board.cards
  const { [key]: _category, ...categoryOf } = board.categoryOf
  const { [key]: _panel, ...assetPanels } = board.assetPanels
  const { [key]: _name, ...names } = board.names ?? {}
  const { [key]: _role, ...roles } = board.roles ?? {}
  const { [key]: _seen, ...seenAt } = board.seenAt ?? {}
  return {
    ...board,
    cards,
    categoryOf,
    assetPanels,
    hiddenKeys: board.hiddenKeys.filter((hidden) => hidden !== key),
    links: board.links.filter((link) => link.from !== key && link.to !== key),
    ...(board.names ? { names } : {}),
    ...(board.roles ? { roles } : {}),
    ...(board.seenAt ? { seenAt } : {})
  }
}

/** The name a window is found by: its role, even after the user renamed the card. */
const roleOf = (board: BoardLayout, key: string): string | undefined =>
  board.roles?.[key] ?? board.names?.[key]

/** The user put this card somewhere or drew rules to it, so its place is worth more than a newer automatic one. */
const isArranged = (board: BoardLayout, key: string): boolean =>
  board.cards[key]?.placed === true ||
  board.links.some((link) => link.from === key || link.to === key)

/** Links of the old cards now meet the new one; a pair already linked keeps its first link, none points at itself. */
function withLinksMoved(
  links: readonly BoardLink[],
  from: ReadonlySet<string>,
  to: string
): BoardLink[] {
  const swap = (key: string): string => (from.has(key) ? to : key)
  const pairs = new Set<string>()
  return links.flatMap((link) => {
    if (!from.has(link.from) && !from.has(link.to)) {
      return [link]
    }
    const moved = { ...link, from: swap(link.from), to: swap(link.to) }
    const pair = JSON.stringify([moved.from, moved.to])
    if (moved.from === moved.to || pairs.has(pair)) {
      return []
    }
    pairs.add(pair)
    return [moved]
  })
}

/**
 * A window that came back under a new key takes the place of the old card with the same name: position,
 * size, pin, area, links, asset panel. Only an unambiguous name moves anything: one live window has it,
 * and one old key is the newest to carry it, counting cards the user arranged first.
 */
export function adoptByName(
  board: BoardLayout,
  live: readonly CardIdentity[],
  now: number
): BoardLayout {
  const liveByKey = new Map(live.map((card) => [card.key, card]))
  const liveCount = new Map<string, number>()
  for (const card of live) {
    if (card.name) {
      liveCount.set(card.name, (liveCount.get(card.name) ?? 0) + 1)
    }
  }
  let next = board
  for (const card of live) {
    // A recorded card nobody placed may still take the old place: it first showed up while the old window was open.
    const recorded = roleOf(next, card.key)
    const mayMove =
      recorded === undefined ||
      (!next.cards[card.key]?.placed && (recorded === card.name || card.fromDesk === true))
    if (!card.name || !mayMove || liveCount.get(card.name) !== 1) {
      continue
    }
    const current = next
    // A tab reused for something else keeps its old role on record; the desk knows who really has the role.
    const isFree = (key: string): boolean => {
      const holder = liveByKey.get(key)
      return !holder || (card.fromDesk === true && holder.name !== card.name)
    }
    const old = Object.keys(current.names ?? {}).filter(
      (key) =>
        key !== card.key &&
        roleOf(current, key) === card.name &&
        key in current.cards &&
        isFree(key)
    )
    const arranged = old.filter((key) => isArranged(current, key))
    const candidates = arranged.length > 0 ? arranged : old
    const seen = (key: string): number => current.seenAt?.[key] ?? 0
    const newest = Math.max(...candidates.map(seen))
    const best = candidates.filter((key) => seen(key) === newest)
    if (old.length === 0 || best.length !== 1) {
      continue
    }
    // Before any old card goes, or its links would go with it.
    next = { ...next, links: withLinksMoved(next.links, new Set([...old, card.key]), card.key) }
    // Where the user already put this window stays; only the old card's links come along.
    next = next.cards[card.key]?.placed
      ? dropCard(next, best[0])
      : rekeyBoardCard(next, best[0], card.key)
    for (const stale of old.filter((key) => key !== best[0])) {
      next = dropCard(next, stale)
    }
    next = {
      ...next,
      names: next.roles?.[card.key] ? next.names : { ...next.names, [card.key]: card.name },
      seenAt: { ...next.seenAt, [card.key]: now }
    }
  }
  return next
}

/** Remembers each placed live card's name, and when it was last seen (refreshed daily to spare storage). */
export function recordIdentities(
  board: BoardLayout,
  live: readonly CardIdentity[],
  now: number,
  /** Role names other boards recorded for the same windows. */
  otherNames: Readonly<Record<string, string>> = {}
): BoardLayout {
  let names = board.names
  let seenAt = board.seenAt
  let changed = false
  const corrected: { key: string; name: string }[] = []
  for (const card of live) {
    if (!(card.key in board.cards)) {
      continue
    }
    const other = otherNames[card.key]
    // A window brought from another board keeps the role name it has there, not its tab's name.
    if (board.roles?.[card.key]) {
      // The user named this card; only the user changes it.
    } else if (
      other &&
      !card.fromDesk &&
      names?.[card.key] !== other &&
      (names?.[card.key] === undefined || names[card.key] === card.name)
    ) {
      names = { ...names, [card.key]: other }
      changed = true
    } else if (card.name && names?.[card.key] !== card.name) {
      // A title the agent wrote must not replace the role name the desk gave; a generic "Terminal N" may still be replaced.
      const existing = names?.[card.key]
      if (
        existing === undefined ||
        card.fromDesk ||
        (GENERIC_NAME.test(existing) && !GENERIC_NAME.test(card.name))
      ) {
        if (card.fromDesk && existing !== undefined) {
          corrected.push({ key: card.key, name: card.name })
        }
        names = { ...names, [card.key]: card.name }
        changed = true
      }
    }
    const seen = seenAt?.[card.key]
    if (seen === undefined || now - seen > DAY_MS) {
      seenAt = { ...seenAt, [card.key]: now }
      changed = true
    }
  }
  if (!changed) {
    return board
  }
  // Correcting a role name is not a new partner: a rule already told stays told.
  const links =
    corrected.length > 0
      ? board.links.map((link) =>
          link.appliedFingerprint === linkFingerprint(link, board.names)
            ? { ...link, appliedFingerprint: linkFingerprint(link, names) }
            : link
        )
      : board.links
  return { ...board, links, ...(names ? { names } : {}), ...(seenAt ? { seenAt } : {}) }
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
  now: number,
  otherNames: Readonly<Record<string, string>> = {}
): BoardLayout | null {
  let next = adoptByName(board, live, now)
  const restored = seed ? applyRestore(next, seed, live) : null
  next = restored ?? next
  next = recordIdentities(next, live, now, otherNames)
  next = pruneDeadCards(next, new Set(live.map((card) => card.key)), now)
  const links = migrateLinkFingerprints(next.links, next.names)
  next = links === next.links ? next : { ...next, links: [...links] }
  next = dropEmptiedAreas(board, next)
  return next === board ? null : next
}
