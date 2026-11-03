import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { findWorktreeById } from '@/store/slices/worktree-helpers'
import {
  TERMINAL_CARD_SIZE,
  arrangeGroups,
  assetCardKey,
  centerViewportOn,
  findFreeSlot,
  fitViewportToCards,
  hitTestFrames,
  zoomViewportAt,
  type BoardCardGeometry,
  type BoardRect,
  type BoardViewport,
  type LayoutPreset
} from './board-layout-state'
import { paneKeyOf } from './board-agent-labels'
import { arrangeBoard } from './board-sync'
import { ASSET_DRAG_TYPE, AssetDock } from './AssetDock'
import { AssetLightbox } from './AssetLightbox'
import { BoardAssetCard } from './BoardAssetCard'
import { BoardCategoryFrame } from './BoardCategoryFrame'
import { BoardMissionMap } from './BoardMissionMap'
import { ALL_WORKSPACES, BoardToolbar } from './BoardToolbar'
import { useBoardAutoSync, useBoardViewModel } from './use-board-view-model'
import { BoardNoteCard } from './BoardNoteCard'
import { BoardTerminalCard, boardTerminalTitle } from './BoardTerminalCard'
import { BoardWorkspaceTabs } from './BoardWorkspaceTabs'
import type { BoardCardChange } from './use-board-card-drag'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore } from './dudu-ade-store'
import { useBoardTerminalMeta, useBoardTerminals } from './use-board-terminals'

const WHEEL_ZOOM_SPEED = 0.0015
const GRID_DOT_SPACING = 24
const HIGHLIGHT_MS = 1800

function isInsideCard(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-board-card]') !== null
}

export function InfiniteBoard(): React.JSX.Element {
  const viewportRef = useRef<HTMLDivElement>(null)
  const board = useDuduAdeStore((s) => s.board)
  const assets = useDuduAdeStore((s) => s.assets)
  const terminalModels = useDuduAdeStore((s) => s.terminalModels)
  const focusRequest = useDuduAdeStore((s) => s.focusRequest)
  const setViewport = useDuduAdeStore((s) => s.setViewport)
  const setCard = useDuduAdeStore((s) => s.setCard)
  const setCards = useDuduAdeStore((s) => s.setCards)
  const updateBoard = useDuduAdeStore((s) => s.updateBoard)
  const showTerminal = useDuduAdeStore((s) => s.showTerminal)
  const addNote = useDuduAdeStore((s) => s.addNote)
  const addAssetCard = useDuduAdeStore((s) => s.addAssetCard)
  const createCategory = useDuduAdeStore((s) => s.createCategory)
  const updateCategory = useDuduAdeStore((s) => s.updateCategory)
  const deleteCategory = useDuduAdeStore((s) => s.deleteCategory)
  const moveCategory = useDuduAdeStore((s) => s.moveCategory)
  const assignCategory = useDuduAdeStore((s) => s.assignCategory)
  const worktreesByRepo = useAppStore((s) => s.worktreesByRepo)
  const { terminals, loaded, refresh } = useBoardTerminals()
  const meta = useBoardTerminalMeta(terminals)
  const [workspaceFilter, setWorkspaceFilter] = useState(ALL_WORKSPACES)
  const [highlightKey, setHighlightKey] = useState<string | null>(null)
  const [screen, setScreen] = useState({ width: 0, height: 0 })
  // Pan updates stay local while dragging; the store (and storage) gets the final viewport.
  const [panViewport, setPanViewport] = useState<BoardViewport | null>(null)
  const viewport = panViewport ?? board.viewport
  const viewportStateRef = useRef(viewport)
  viewportStateRef.current = viewport

  useEffect(() => {
    const element = viewportRef.current
    if (!element) {
      return
    }
    const observer = new ResizeObserver(() =>
      setScreen({ width: element.clientWidth, height: element.clientHeight })
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const workspaceName = useCallback(
    (worktreeId: string, worktreePath: string): string =>
      findWorktreeById(worktreesByRepo, worktreeId)?.displayName ||
      worktreePath.split('/').pop() ||
      worktreeId,
    [worktreesByRepo]
  )

  const terminalsByKey = useMemo(() => new Map(terminals.map((terminal) => [terminal.key, terminal])), [terminals])
  const assetsById = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets])

  useBoardAutoSync({ board, terminals, meta, loaded, workspaceName, updateBoard })

  const { terminalKeySet, liveKeys, collapsedKeys, frames, summaries, missionGroups, minimapRects, workspaces } =
    useBoardViewModel({ board, terminals, terminalsByKey, assetsById, workspaceFilter, meta, terminalModels, workspaceName })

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

  const centerOn = useCallback(
    (rect: BoardRect): void => {
      if (screen.width > 0) {
        setViewport(centerViewportOn(rect, screen))
      }
    },
    [screen, setViewport]
  )

  // Focus requests come from the dock, the large preview and the mission map; only a new request moves the board.
  const focusContextRef = useRef({ board, liveKeys, centerOn, updateCategory })
  focusContextRef.current = { board, liveKeys, centerOn, updateCategory }
  useEffect(() => {
    if (!focusRequest) {
      return
    }
    const context = focusContextRef.current
    const geometry = context.board.cards[focusRequest.key]
    if (!geometry || !context.liveKeys.includes(focusRequest.key)) {
      toast(DUDU_ADE_COPY.notOnBoard)
      return
    }
    const categoryId = context.board.categoryOf[focusRequest.key]
    if (categoryId && context.board.categories.find((category) => category.id === categoryId)?.collapsed) {
      context.updateCategory(categoryId, { collapsed: false })
    }
    context.centerOn(geometry)
    setHighlightKey(focusRequest.key)
    const timer = setTimeout(() => setHighlightKey(null), HIGHLIGHT_MS)
    return () => clearTimeout(timer)
  }, [focusRequest])

  const toBoardPoint = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = viewportRef.current?.getBoundingClientRect()
    const current = viewportStateRef.current
    return {
      x: (clientX - (rect?.left ?? 0) - current.x) / current.zoom,
      y: (clientY - (rect?.top ?? 0) - current.y) / current.zoom
    }
  }
  const screenCenterPoint = (): { x: number; y: number } => ({
    x: (screen.width / 2 - viewport.x) / viewport.zoom,
    y: (screen.height / 2 - viewport.y) / viewport.zoom
  })

  /** Moving a card's title bar into a frame files it there; dropping it outside every frame unfiles it. */
  const commitCard = useCallback(
    (key: string, geometry: BoardCardGeometry, change: BoardCardChange): void => {
      setCard(key, geometry)
      if (change !== 'move') {
        return
      }
      const point = { x: geometry.x + geometry.w / 2, y: geometry.y + 16 }
      const target = hitTestFrames(
        point,
        frames.filter(({ category }) => !category.collapsed).map(({ category, rect }) => ({ id: category.id, rect }))
      )
      if ((board.categoryOf[key] ?? null) !== target) {
        assignCategory([key], target)
      }
    },
    [frames, board.categoryOf, setCard, assignCategory]
  )

  // Stable for memoized cards: panning re-renders the board, not every terminal preview.
  const commitRef = useRef(commitCard)
  commitRef.current = commitCard
  const onCommitCard = useCallback(
    (key: string, geometry: BoardCardGeometry, change: BoardCardChange) => commitRef.current(key, geometry, change),
    []
  )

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
    setViewport(zoomViewportAt(viewport, viewport.zoom * factor, { x: screen.width / 2, y: screen.height / 2 }))
  }

  const fitAll = (): void => {
    const next = fitViewportToCards(
      [...liveKeys.map((key) => board.cards[key]), ...frames.map((frame) => frame.rect)],
      screen
    )
    if (next) {
      setViewport(next)
    }
  }

  const applyPreset = (preset: LayoutPreset): void => {
    updateBoard((current) => arrangeBoard(current, liveKeys, preset))
  }

  const arrangeCategory = (categoryId: string, rect: BoardRect, keys: string[]): void => {
    const { cards } = arrangeGroups([{ id: categoryId, keys }], board.cards, 'grid', { x: rect.x, y: rect.y })
    setCards(cards)
  }

  const addTerminalToBoard = (key: string): void => {
    const occupied = liveKeys.map((liveKey) => board.cards[liveKey])
    showTerminal(key, board.cards[key] ?? findFreeSlot(occupied, TERMINAL_CARD_SIZE, 3, screenCenterPoint()))
    setTimeout(() => useDuduAdeStore.getState().focusCard(key), 0)
  }

  const offBoardTerminals = terminals.filter((terminal) => !liveKeys.includes(terminal.key))

  const viewportRect: BoardRect = {
    x: -viewport.x / viewport.zoom,
    y: -viewport.y / viewport.zoom,
    w: Math.max(1, screen.width) / viewport.zoom,
    h: Math.max(1, screen.height) / viewport.zoom
  }

  const onDrop = (event: React.DragEvent<HTMLDivElement>): void => {
    const assetId = event.dataTransfer.getData(ASSET_DRAG_TYPE)
    if (!assetId) {
      return
    }
    event.preventDefault()
    const point = toBoardPoint(event.clientX, event.clientY)
    const at = { x: point.x - 160, y: point.y - 16 }
    addAssetCard(assetId, at)
    const target = hitTestFrames(
      { x: point.x, y: point.y },
      frames.filter(({ category }) => !category.collapsed).map(({ category, rect }) => ({ id: category.id, rect }))
    )
    assignCategory([assetCardKey(assetId)], target)
  }

  const dotSize = GRID_DOT_SPACING * viewport.zoom
  return (
    <div className="flex h-full w-full min-w-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <BoardWorkspaceTabs />
        <div
          ref={viewportRef}
          className="relative min-h-0 flex-1 cursor-default overflow-hidden bg-background select-none"
          style={{
            backgroundImage:
              'radial-gradient(circle, color-mix(in srgb, var(--muted-foreground) 28%, transparent) 1px, transparent 1px)',
            backgroundSize: `${dotSize}px ${dotSize}px`,
            backgroundPosition: `${viewport.x}px ${viewport.y}px`
          }}
          onPointerDown={startPan}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes(ASSET_DRAG_TYPE)) {
              event.preventDefault()
              event.dataTransfer.dropEffect = 'copy'
            }
          }}
          onDrop={onDrop}
        >
          <div
            className="absolute top-0 left-0"
            style={{
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              transformOrigin: '0 0'
            }}
          >
            {frames.map(({ category, keys, rect }) => (
              <BoardCategoryFrame
                key={category.id}
                category={category}
                rect={rect}
                zoom={viewport.zoom}
                summary={summaries.get(category.id) ?? { count: 0, buckets: { working: 0, attention: 0, waiting: 0 }, models: '' }}
                onMoveBy={(dx, dy) => moveCategory(category.id, keys, dx, dy)}
                onRename={(name) => updateCategory(category.id, { name })}
                onColor={(color) => updateCategory(category.id, { color })}
                onToggleCollapse={() => updateCategory(category.id, { collapsed: !category.collapsed })}
                onArrange={() => arrangeCategory(category.id, rect, keys)}
                onDelete={() => deleteCategory(category.id)}
              />
            ))}
            {liveKeys.map((key) => {
              if (collapsedKeys.has(key)) {
                return null
              }
              const geometry = board.cards[key]
              const highlighted = highlightKey === key
              const terminal = terminalsByKey.get(key)
              if (terminal) {
                return (
                  <BoardTerminalCard
                    key={key}
                    terminal={terminal}
                    workspaceName={workspaceName(terminal.worktreeId, terminal.worktreePath)}
                    geometry={geometry}
                    zoom={viewport.zoom}
                    status={meta.get(key)?.status}
                    model={terminalModels[paneKeyOf(terminal)]}
                    highlighted={highlighted}
                    onCommitCard={onCommitCard}
                  />
                )
              }
              const note = board.notes[key]
              if (note) {
                return (
                  <BoardNoteCard
                    key={key}
                    noteKey={key}
                    note={note}
                    geometry={geometry}
                    zoom={viewport.zoom}
                    highlighted={highlighted}
                    onCommitCard={onCommitCard}
                  />
                )
              }
              const asset = assetsById.get(key.slice('asset:'.length))
              return asset ? (
                <BoardAssetCard
                  key={key}
                  asset={asset}
                  card={geometry}
                  zoom={viewport.zoom}
                  highlighted={highlighted}
                  onCommitCard={onCommitCard}
                />
              ) : null
            })}
          </div>

          {loaded && terminals.length === 0 && liveKeys.length === 0 ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-8 text-center text-sm text-muted-foreground">
              {DUDU_ADE_COPY.boardEmpty}
            </div>
          ) : null}

          <BoardToolbar
            zoom={viewport.zoom}
            offBoardTerminals={offBoardTerminals.map((terminal) => ({
              key: terminal.key,
              title: boardTerminalTitle(terminal),
              workspace: workspaceName(terminal.worktreeId, terminal.worktreePath)
            }))}
            workspaces={workspaces}
            workspaceFilter={workspaceFilter}
            onWorkspaceFilter={setWorkspaceFilter}
            hasHidden={board.hiddenKeys.some((key) => terminalKeySet.has(key))}
            onShowHidden={() => updateBoard(() => ({ hiddenKeys: [] }))}
            onRefresh={refresh}
            onFit={fitAll}
            onZoomBy={zoomBy}
            onCreateCategory={() => {
              const center = screenCenterPoint()
              createCategory(DUDU_ADE_COPY.newCategory, { x: center.x - 180, y: center.y - 80 })
            }}
            onAddTerminal={addTerminalToBoard}
            onAddNote={(kind) => {
              const center = screenCenterPoint()
              addNote(kind, { x: center.x - 140, y: center.y - 120 })
            }}
            onPreset={applyPreset}
          />

          <BoardMissionMap
            groups={missionGroups}
            rects={minimapRects}
            viewportRect={viewportRect}
            onFocus={(key) => useDuduAdeStore.getState().focusCard(key)}
            onJump={(point) =>
              setViewport({
                zoom: viewport.zoom,
                x: screen.width / 2 - point.x * viewport.zoom,
                y: screen.height / 2 - point.y * viewport.zoom
              })
            }
          />
          <div className="pointer-events-none absolute bottom-3 left-3 text-2xs text-muted-foreground">
            {DUDU_ADE_COPY.boardHint}
          </div>
          <AssetLightbox />
        </div>
      </div>
      <AssetDock />
    </div>
  )
}
