export type BoardViewport = { x: number; y: number; zoom: number }

export type BoardCardGeometry = { x: number; y: number; w: number; h: number; collapsed?: boolean }

export type BoardAssetCardRecord = BoardCardGeometry & { assetId: string }

export type BoardLayout = {
  viewport: BoardViewport
  /** Keyed by stable terminal pane identity (worktree, tab, leaf), which survives PTY restarts. */
  terminalCards: Record<string, BoardCardGeometry>
  /** Terminals the user took off the board; they stay hidden until re-added. */
  hiddenTerminalKeys: string[]
  assetCards: BoardAssetCardRecord[]
}

export const BOARD_MIN_ZOOM = 0.2
export const BOARD_MAX_ZOOM = 2
export const TERMINAL_CARD_SIZE = { w: 640, h: 400 }
export const ASSET_CARD_SIZE = { w: 320, h: 280 }
export const BOARD_CARD_GAP = 32
export const BOARD_HEADER_HEIGHT = 32

export function emptyBoardLayout(): BoardLayout {
  return {
    viewport: { x: 40, y: 40, zoom: 0.8 },
    terminalCards: {},
    hiddenTerminalKeys: [],
    assetCards: []
  }
}

export function isBoardLayout(value: unknown): boolean {
  if (!value || typeof value !== 'object') {
    return false
  }
  const layout = value as Partial<BoardLayout>
  return (
    !!layout.viewport &&
    typeof layout.viewport.zoom === 'number' &&
    !!layout.terminalCards &&
    typeof layout.terminalCards === 'object' &&
    Array.isArray(layout.hiddenTerminalKeys) &&
    Array.isArray(layout.assetCards)
  )
}

export function clampZoom(zoom: number): number {
  return Math.min(BOARD_MAX_ZOOM, Math.max(BOARD_MIN_ZOOM, zoom))
}

/** Zoom around a screen point so the content under the cursor stays put. */
export function zoomViewportAt(
  viewport: BoardViewport,
  nextZoom: number,
  anchor: { x: number; y: number }
): BoardViewport {
  const zoom = clampZoom(nextZoom)
  const ratio = zoom / viewport.zoom
  return {
    zoom,
    x: anchor.x - (anchor.x - viewport.x) * ratio,
    y: anchor.y - (anchor.y - viewport.y) * ratio
  }
}

function overlaps(a: BoardCardGeometry, b: BoardCardGeometry): boolean {
  return (
    a.x < b.x + b.w + BOARD_CARD_GAP / 2 &&
    b.x < a.x + a.w + BOARD_CARD_GAP / 2 &&
    a.y < b.y + b.h + BOARD_CARD_GAP / 2 &&
    b.y < a.y + a.h + BOARD_CARD_GAP / 2
  )
}

/** First free grid slot (row-major, `columns` wide) that overlaps no existing card. */
export function findFreeSlot(
  occupied: readonly BoardCardGeometry[],
  size: { w: number; h: number },
  columns = 3
): BoardCardGeometry {
  const stepX = TERMINAL_CARD_SIZE.w + BOARD_CARD_GAP
  const stepY = TERMINAL_CARD_SIZE.h + BOARD_CARD_GAP
  for (let index = 0; index < 400; index += 1) {
    const candidate = {
      x: (index % columns) * stepX,
      y: Math.floor(index / columns) * stepY,
      ...size
    }
    if (!occupied.some((card) => overlaps(card, candidate))) {
      return candidate
    }
  }
  const bottom = occupied.reduce((max, card) => Math.max(max, card.y + card.h), 0)
  return { x: 0, y: bottom + BOARD_CARD_GAP, ...size }
}

/** Place every key in a fresh grid, keeping the given order. */
export function arrangeInGrid(
  keys: readonly string[],
  size: { w: number; h: number },
  columns = 3
): Record<string, BoardCardGeometry> {
  const placed: Record<string, BoardCardGeometry> = {}
  keys.forEach((key, index) => {
    placed[key] = {
      x: (index % columns) * (size.w + BOARD_CARD_GAP),
      y: Math.floor(index / columns) * (size.h + BOARD_CARD_GAP),
      ...size
    }
  })
  return placed
}

/** Viewport that shows every card inside a screen box, capped at 100%. */
export function fitViewportToCards(
  cards: readonly BoardCardGeometry[],
  screen: { width: number; height: number },
  padding = 48
): BoardViewport | null {
  if (cards.length === 0 || screen.width <= 0 || screen.height <= 0) {
    return null
  }
  const minX = Math.min(...cards.map((card) => card.x))
  const minY = Math.min(...cards.map((card) => card.y))
  const maxX = Math.max(...cards.map((card) => card.x + card.w))
  const maxY = Math.max(
    ...cards.map((card) => card.y + (card.collapsed ? BOARD_HEADER_HEIGHT : card.h))
  )
  const zoom = clampZoom(
    Math.min(
      1,
      (screen.width - padding * 2) / Math.max(1, maxX - minX),
      (screen.height - padding * 2) / Math.max(1, maxY - minY)
    )
  )
  return { zoom, x: padding - minX * zoom, y: padding - minY * zoom }
}
