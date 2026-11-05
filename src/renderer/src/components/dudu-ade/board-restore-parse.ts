import {
  CATEGORY_COLORS,
  type BoardCardGeometry,
  type BoardNote,
  type BoardNoteKind,
  type BoardRect,
  type BoardViewport
} from './board-layout-state'

export type SeedCard = { name: string; geometry: BoardCardGeometry; area: string | null }
export type SeedLink = { from: string; to: string; label: string | null }
export type SeedArea = { name: string; color: string; rect: BoardRect }

/** The one-time layout file made from a backup: windows by name, not by the keys that no longer exist. */
export type RestoreSeed = {
  source: string
  viewport: BoardViewport | null
  chatSessions: Record<string, string>
  aliases: Record<string, string[]>
  cards: SeedCard[]
  links: SeedLink[]
  areas: SeedArea[]
  notes: Record<string, BoardNote>
  noteCards: Record<string, BoardCardGeometry>
}

const NOTE_KINDS: readonly string[] = [
  'sticky',
  'text',
  'checklist',
  'kanban',
  'web',
  'git',
  'artifact',
  'markdown'
]

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

function rectOf(value: unknown): BoardRect | null {
  return isRecord(value) && finite(value.x) && finite(value.y) && finite(value.w) && finite(value.h)
    ? { x: value.x, y: value.y, w: value.w, h: value.h }
    : null
}

function geometryOf(value: unknown): BoardCardGeometry | null {
  const rect = rectOf(value)
  if (!rect || !isRecord(value)) {
    return null
  }
  return {
    ...rect,
    ...(value.collapsed === true ? { collapsed: true } : {}),
    ...(value.fitPty === true ? { fitPty: true } : {}),
    ...(value.pinned === true ? { pinned: true } : {})
  }
}

/** Reads the restore file, keeping every entry that is well formed and skipping the rest; null when it is not a restore file. */
export function parseRestoreSeed(text: string): RestoreSeed | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(raw) || raw.version !== 1 || typeof raw.source !== 'string') {
    return null
  }
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
  const viewport =
    isRecord(raw.viewport) &&
    finite(raw.viewport.x) &&
    finite(raw.viewport.y) &&
    finite(raw.viewport.zoom)
      ? { x: raw.viewport.x, y: raw.viewport.y, zoom: raw.viewport.zoom }
      : null
  const strings = (value: unknown): Record<string, string> =>
    Object.fromEntries(
      Object.entries(isRecord(value) ? value : {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string'
      )
    )
  const notes: Record<string, BoardNote> = {}
  const noteCards: Record<string, BoardCardGeometry> = {}
  for (const [key, note] of Object.entries(isRecord(raw.notes) ? raw.notes : {})) {
    const geometry = isRecord(raw.noteCards) ? geometryOf(raw.noteCards[key]) : null
    if (
      key.startsWith('note:') &&
      isRecord(note) &&
      NOTE_KINDS.includes(String(note.kind)) &&
      geometry
    ) {
      notes[key] = {
        ...note,
        kind: note.kind as BoardNoteKind,
        items: Array.isArray(note.items) ? note.items : []
      } as BoardNote
      noteCards[key] = geometry
    }
  }
  return {
    source: raw.source,
    viewport,
    chatSessions: strings(raw.chatSessions),
    aliases: Object.fromEntries(
      Object.entries(isRecord(raw.aliases) ? raw.aliases : {}).map(([name, list]) => [
        name,
        Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : []
      ])
    ),
    cards: list(raw.cards).flatMap((card) => {
      const geometry = isRecord(card) ? geometryOf(card.geometry) : null
      return isRecord(card) && typeof card.name === 'string' && geometry
        ? [{ name: card.name, geometry, area: typeof card.area === 'string' ? card.area : null }]
        : []
    }),
    links: list(raw.links).flatMap((link) =>
      isRecord(link) && typeof link.from === 'string' && typeof link.to === 'string'
        ? [
            {
              from: link.from,
              to: link.to,
              label: typeof link.label === 'string' ? link.label : null
            }
          ]
        : []
    ),
    areas: list(raw.areas).flatMap((area) => {
      const rect = isRecord(area) ? rectOf(area.rect) : null
      return isRecord(area) && typeof area.name === 'string' && rect
        ? [
            {
              name: area.name,
              color: typeof area.color === 'string' ? area.color : CATEGORY_COLORS[0],
              rect
            }
          ]
        : []
    }),
    notes,
    noteCards
  }
}
