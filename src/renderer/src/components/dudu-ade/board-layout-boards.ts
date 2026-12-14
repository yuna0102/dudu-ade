import { parseRestoreSeed, type RestoreSeed } from './board-restore'

/*
 * The layout file keeps every board: `boards` maps a board id to that board's saved layout. The top level stays
 * the first board's layout so an older build (or a rollback) still reads it as before.
 */

export type LayoutFile = {
  /** Top-level layout; in a file written before `boards` existed it belongs to the first board only. */
  main: RestoreSeed | null
  boards: Record<string, RestoreSeed>
  /** Raw per-board entries, kept as written so a save only replaces the active one. */
  raw: Record<string, Record<string, unknown>>
  top: Record<string, unknown> | null
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

export const EMPTY_LAYOUT_FILE: LayoutFile = { main: null, boards: {}, raw: {}, top: null }

export function parseLayoutFile(text: string | null): LayoutFile {
  if (!text) {
    return EMPTY_LAYOUT_FILE
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return EMPTY_LAYOUT_FILE
  }
  if (!isRecord(parsed)) {
    return EMPTY_LAYOUT_FILE
  }
  const { boards: rawBoards, ...top } = parsed
  const boards: Record<string, RestoreSeed> = {}
  const raw: Record<string, Record<string, unknown>> = {}
  for (const [id, entry] of Object.entries(isRecord(rawBoards) ? rawBoards : {})) {
    const seed = isRecord(entry) ? parseRestoreSeed(JSON.stringify(entry)) : null
    if (seed && isRecord(entry)) {
      boards[id] = seed
      raw[id] = entry
    }
  }
  return { main: parseRestoreSeed(JSON.stringify(top)), boards, raw, top }
}

/** One board's saved layout; the old single-board layout only ever applies to the first board. */
export function seedOfBoard(
  file: LayoutFile,
  boardId: string,
  firstBoardId: string
): RestoreSeed | null {
  return file.boards[boardId] ?? (boardId === firstBoardId ? file.main : null)
}

/** The file after saving the active board: other boards keep what they had, deleted boards drop out. */
export function layoutFileText(
  previous: LayoutFile,
  active: { id: string; seed: Record<string, unknown> },
  boardIds: readonly string[]
): string {
  const kept = new Set(boardIds)
  const boards: Record<string, Record<string, unknown>> = {}
  for (const [id, entry] of Object.entries(previous.raw)) {
    if (kept.has(id)) {
      boards[id] = entry
    }
  }
  boards[active.id] = active.seed
  const firstId = boardIds[0]
  // The top level is the first board's layout; an old top level only stands in while that board has no entry.
  const top = boards[firstId] ?? (active.id === firstId ? active.seed : (previous.top ?? {}))
  return JSON.stringify({ ...top, boards }, null, 2)
}

/** What decides whether the file changed: everything except the save times. */
export function layoutFileContent(text: string): string {
  const { source: _source, boards, ...content } = JSON.parse(text) as Record<string, unknown>
  const inner = Object.fromEntries(
    Object.entries(isRecord(boards) ? boards : {}).map(([id, entry]) => {
      const { source: _entrySource, ...rest } = isRecord(entry) ? entry : {}
      return [id, rest]
    })
  )
  return JSON.stringify({ ...content, boards: inner })
}
