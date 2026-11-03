import { ChevronDown, ChevronRight, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { BOARD_HEADER_HEIGHT, type BoardCardGeometry } from './board-layout-state'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useBoardCardDrag, type BoardCardChange } from './use-board-card-drag'

/** Shared chrome for every board card: draggable title bar, collapse, remove and a resize corner. */
export function BoardCardFrame({
  geometry,
  zoom,
  onCommit,
  onRemove,
  icon,
  title,
  subtitle,
  badges,
  actions,
  highlighted = false,
  children
}: {
  geometry: BoardCardGeometry
  zoom: number
  onCommit: (geometry: BoardCardGeometry, change: BoardCardChange) => void
  onRemove: () => void
  icon?: React.ReactNode
  title: string
  subtitle?: string
  badges?: React.ReactNode
  actions?: React.ReactNode
  highlighted?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const { live, dragging, startMove, startResize } = useBoardCardDrag({ geometry, zoom, onCommit })
  const collapsed = live.collapsed === true
  return (
    <div
      data-board-card
      className={cn(
        'absolute flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-xs',
        dragging && 'z-10 ring-2 ring-ring/40',
        highlighted && 'z-10 ring-4 ring-primary/70 transition-shadow'
      )}
      style={{
        left: live.x,
        top: live.y,
        width: live.w,
        height: collapsed ? BOARD_HEADER_HEIGHT : live.h
      }}
    >
      <div
        className="flex shrink-0 cursor-grab items-center gap-1.5 border-b border-border bg-muted/40 pl-1 pr-1 active:cursor-grabbing"
        style={{ height: BOARD_HEADER_HEIGHT }}
        onPointerDown={startMove}
      >
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={collapsed ? DUDU_ADE_COPY.expand : DUDU_ADE_COPY.collapse}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onCommit({ ...geometry, collapsed: !collapsed }, 'collapse')}
        >
          {collapsed ? <ChevronRight /> : <ChevronDown />}
        </Button>
        {icon}
        <div className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="truncate text-xs font-medium">{title}</span>
          {subtitle ? (
            <span className="truncate font-mono text-3xs text-muted-foreground">{subtitle}</span>
          ) : null}
        </div>
        {badges}
        <div className="flex items-center" onPointerDown={(event) => event.stopPropagation()}>
          {actions}
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={DUDU_ADE_COPY.removeFromBoard}
            title={DUDU_ADE_COPY.removeFromBoard}
            onClick={onRemove}
          >
            <X />
          </Button>
        </div>
      </div>
      {collapsed ? null : (
        <>
          <div className="relative min-h-0 flex-1" data-board-card-body>
            {children}
          </div>
          <div
            className="absolute right-0 bottom-0 size-4 cursor-nwse-resize"
            onPointerDown={startResize}
            aria-hidden
          />
        </>
      )}
    </div>
  )
}
