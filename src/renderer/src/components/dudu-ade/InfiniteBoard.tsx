import { useEffect, useMemo, useRef, useState } from 'react'
import { Eye, LayoutGrid, Maximize, Minus, Plus, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/store'
import { findWorktreeById } from '@/store/slices/worktree-helpers'
import {
  BOARD_CARD_GAP,
  TERMINAL_CARD_SIZE,
  arrangeInGrid,
  findFreeSlot,
  fitViewportToCards,
  zoomViewportAt,
  type BoardCardGeometry,
  type BoardViewport
} from './board-layout-state'
import { BoardAssetCard } from './BoardAssetCard'
import { BoardTerminalCard } from './BoardTerminalCard'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore } from './dudu-ade-store'
import { useBoardTerminals } from './use-board-terminals'

const ALL_WORKSPACES = '__all__'
const WHEEL_ZOOM_SPEED = 0.0015
const GRID_DOT_SPACING = 24

function isInsideCard(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-board-card]') !== null
}

export function InfiniteBoard(): React.JSX.Element {
  const viewportRef = useRef<HTMLDivElement>(null)
  const board = useDuduAdeStore((s) => s.board)
  const assets = useDuduAdeStore((s) => s.assets)
  const setViewport = useDuduAdeStore((s) => s.setViewport)
  const setTerminalCards = useDuduAdeStore((s) => s.setTerminalCards)
  const showAllTerminals = useDuduAdeStore((s) => s.showAllTerminals)
  const worktreesByRepo = useAppStore((s) => s.worktreesByRepo)
  const { terminals, loaded, refresh } = useBoardTerminals()
  const [workspaceFilter, setWorkspaceFilter] = useState(ALL_WORKSPACES)
  // Pan updates stay local while dragging; the store (and storage) gets the final viewport.
  const [panViewport, setPanViewport] = useState<BoardViewport | null>(null)
  const viewport = panViewport ?? board.viewport
  const viewportStateRef = useRef(viewport)
  viewportStateRef.current = viewport

  const workspaceName = (worktreeId: string, worktreePath: string): string =>
    findWorktreeById(worktreesByRepo, worktreeId)?.displayName ||
    worktreePath.split('/').pop() ||
    worktreeId

  const workspaces = useMemo(() => {
    const byId = new Map<string, string>()
    for (const terminal of terminals) {
      byId.set(
        terminal.worktreeId,
        findWorktreeById(worktreesByRepo, terminal.worktreeId)?.displayName ||
          terminal.worktreePath.split('/').pop() ||
          terminal.worktreeId
      )
    }
    return [...byId.entries()]
  }, [terminals, worktreesByRepo])

  const hidden = useMemo(() => new Set(board.hiddenTerminalKeys), [board.hiddenTerminalKeys])
  const visibleTerminals = terminals.filter(
    (terminal) =>
      !hidden.has(terminal.key) &&
      (workspaceFilter === ALL_WORKSPACES || terminal.worktreeId === workspaceFilter)
  )
  const hiddenCount = terminals.filter((terminal) => hidden.has(terminal.key)).length
  const assetsById = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets])

  // New terminals get the next free slot once; saved positions always win.
  useEffect(() => {
    const unplaced = terminals.filter((terminal) => !board.terminalCards[terminal.key])
    if (unplaced.length === 0) {
      return
    }
    const occupied: BoardCardGeometry[] = [
      ...Object.values(board.terminalCards),
      ...board.assetCards
    ]
    const placed: Record<string, BoardCardGeometry> = {}
    for (const terminal of unplaced) {
      const slot = findFreeSlot(occupied, TERMINAL_CARD_SIZE)
      placed[terminal.key] = slot
      occupied.push(slot)
    }
    setTerminalCards(placed)
  }, [terminals, board.terminalCards, board.assetCards, setTerminalCards])

  // Native listener: React wheel handlers are passive and cannot stop page zoom.
  useEffect(() => {
    const element = viewportRef.current
    if (!element) {
      return
    }
    const onWheel = (event: WheelEvent): void => {
      const current = viewportStateRef.current
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault()
        const rect = element.getBoundingClientRect()
        setViewport(
          zoomViewportAt(current, current.zoom * Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED * 4), {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
          })
        )
        return
      }
      // Card bodies own their scroll (terminal scrollback, documents).
      if (event.target instanceof Element && event.target.closest('[data-board-card-body]')) {
        return
      }
      event.preventDefault()
      setViewport({ ...current, x: current.x - event.deltaX, y: current.y - event.deltaY })
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [setViewport])

  const startPan = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0 || isInsideCard(event.target)) {
      return
    }
    const element = event.currentTarget
    element.setPointerCapture(event.pointerId)
    const origin = { x: event.clientX, y: event.clientY }
    const base = viewportStateRef.current
    let latest = base
    const onMove = (move: PointerEvent): void => {
      latest = { ...base, x: base.x + move.clientX - origin.x, y: base.y + move.clientY - origin.y }
      setPanViewport(latest)
    }
    const onUp = (): void => {
      element.removeEventListener('pointermove', onMove)
      element.removeEventListener('pointerup', onUp)
      element.removeEventListener('pointercancel', onUp)
      setPanViewport(null)
      setViewport(latest)
    }
    element.addEventListener('pointermove', onMove)
    element.addEventListener('pointerup', onUp)
    element.addEventListener('pointercancel', onUp)
  }

  const zoomBy = (factor: number): void => {
    const rect = viewportRef.current?.getBoundingClientRect()
    const anchor = rect ? { x: rect.width / 2, y: rect.height / 2 } : { x: 0, y: 0 }
    setViewport(zoomViewportAt(viewport, viewport.zoom * factor, anchor))
  }

  const fitAll = (): void => {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) {
      return
    }
    const cards = [
      ...visibleTerminals.map((terminal) => board.terminalCards[terminal.key]).filter(Boolean),
      ...board.assetCards
    ]
    const next = fitViewportToCards(cards, { width: rect.width, height: rect.height })
    if (next) {
      setViewport(next)
    }
  }

  const arrange = (): void => {
    const columns = Math.max(1, Math.ceil(Math.sqrt(visibleTerminals.length)))
    setTerminalCards(
      arrangeInGrid(
        visibleTerminals.map((terminal) => terminal.key),
        TERMINAL_CARD_SIZE,
        columns
      )
    )
    // Asset cards line up under the terminals.
    const rows = Math.ceil(visibleTerminals.length / columns)
    const top = rows * (TERMINAL_CARD_SIZE.h + BOARD_CARD_GAP)
    for (const [index, card] of board.assetCards.entries()) {
      useDuduAdeStore.getState().setAssetCard(card.assetId, {
        ...card,
        x: (index % 6) * (card.w + BOARD_CARD_GAP),
        y: top + Math.floor(index / 6) * (card.h + BOARD_CARD_GAP)
      })
    }
  }

  const dotSize = GRID_DOT_SPACING * viewport.zoom
  return (
    <div
      ref={viewportRef}
      className="relative h-full w-full cursor-default overflow-hidden bg-background select-none"
      style={{
        backgroundImage:
          'radial-gradient(circle, color-mix(in srgb, var(--muted-foreground) 28%, transparent) 1px, transparent 1px)',
        backgroundSize: `${dotSize}px ${dotSize}px`,
        backgroundPosition: `${viewport.x}px ${viewport.y}px`
      }}
      onPointerDown={startPan}
    >
      <div
        className="absolute top-0 left-0"
        style={{
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
          transformOrigin: '0 0'
        }}
      >
        {visibleTerminals.map((terminal) => {
          const geometry = board.terminalCards[terminal.key]
          return geometry ? (
            <BoardTerminalCard
              key={terminal.key}
              terminal={terminal}
              workspaceName={workspaceName(terminal.worktreeId, terminal.worktreePath)}
              geometry={geometry}
              zoom={viewport.zoom}
            />
          ) : null
        })}
        {board.assetCards.map((card) => {
          const asset = assetsById.get(card.assetId)
          return asset ? (
            <BoardAssetCard key={card.assetId} asset={asset} card={card} zoom={viewport.zoom} />
          ) : null
        })}
      </div>

      {loaded && terminals.length === 0 && board.assetCards.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-8 text-center text-sm text-muted-foreground">
          {DUDU_ADE_COPY.boardEmpty}
        </div>
      ) : null}

      <div
        className="absolute top-3 right-3 flex items-center gap-1 rounded-lg border border-border bg-card/95 p-1 shadow-xs"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <select
          className="h-6 max-w-44 rounded-md border border-border bg-background px-1.5 text-xs"
          value={workspaceFilter}
          onChange={(event) => setWorkspaceFilter(event.target.value)}
          aria-label={DUDU_ADE_COPY.allWorkspaces}
        >
          <option value={ALL_WORKSPACES}>{DUDU_ADE_COPY.allWorkspaces}</option>
          {workspaces.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        {hiddenCount > 0 ? (
          <Button variant="ghost" size="xs" onClick={showAllTerminals}>
            <Eye />
            {`숨긴 터미널 ${hiddenCount}개 다시 보기`}
          </Button>
        ) : null}
        <Button variant="ghost" size="icon-xs" aria-label={DUDU_ADE_COPY.refresh} title={DUDU_ADE_COPY.refresh} onClick={refresh}>
          <RefreshCw />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label={DUDU_ADE_COPY.arrange} title={DUDU_ADE_COPY.arrange} onClick={arrange}>
          <LayoutGrid />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label={DUDU_ADE_COPY.fitAll} title={DUDU_ADE_COPY.fitAll} onClick={fitAll}>
          <Maximize />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label={DUDU_ADE_COPY.zoomOut} title={DUDU_ADE_COPY.zoomOut} onClick={() => zoomBy(1 / 1.2)}>
          <Minus />
        </Button>
        <button
          type="button"
          className="w-11 text-center text-2xs text-muted-foreground tabular-nums hover:text-foreground"
          title={DUDU_ADE_COPY.zoomReset}
          onClick={() => zoomBy(1 / viewport.zoom)}
        >
          {Math.round(viewport.zoom * 100)}%
        </button>
        <Button variant="ghost" size="icon-xs" aria-label={DUDU_ADE_COPY.zoomIn} title={DUDU_ADE_COPY.zoomIn} onClick={() => zoomBy(1.2)}>
          <Plus />
        </Button>
      </div>
      <div className="pointer-events-none absolute bottom-3 left-3 text-2xs text-muted-foreground">
        {DUDU_ADE_COPY.boardHint}
      </div>
    </div>
  )
}
