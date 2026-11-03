import { useState } from 'react'
import { ChevronDown, ChevronRight, LayoutGrid, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CATEGORY_COLORS, FRAME_LABEL, type BoardCategory, type BoardRect } from './board-layout-state'
import { BUCKET_LABELS, type BoardAgentBucket } from './board-agent-labels'
import { DUDU_ADE_COPY } from './dudu-ade-copy'

export type CategorySummary = {
  count: number
  buckets: Record<BoardAgentBucket, number>
  models: string
}

/** Named, colored area behind a category's cards; its label row drags, renames, sorts and folds the group. */
export function BoardCategoryFrame({
  category,
  rect,
  zoom,
  summary,
  onMoveBy,
  onRename,
  onColor,
  onToggleCollapse,
  onArrange,
  onDelete
}: {
  category: BoardCategory
  rect: BoardRect
  zoom: number
  summary: CategorySummary
  onMoveBy: (dx: number, dy: number) => void
  onRename: (name: string) => void
  onColor: (color: string) => void
  onToggleCollapse: () => void
  onArrange: () => void
  onDelete: () => void
}): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const collapsed = category.collapsed === true

  const startDrag = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0 || editing) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    const target = event.currentTarget
    target.setPointerCapture(event.pointerId)
    let last = { x: event.clientX, y: event.clientY }
    const onMove = (move: PointerEvent): void => {
      const dx = (move.clientX - last.x) / zoom
      const dy = (move.clientY - last.y) / zoom
      last = { x: move.clientX, y: move.clientY }
      if (dx !== 0 || dy !== 0) {
        onMoveBy(dx, dy)
      }
    }
    const onUp = (): void => {
      target.removeEventListener('pointermove', onMove)
      target.removeEventListener('pointerup', onUp)
      target.removeEventListener('pointercancel', onUp)
    }
    target.addEventListener('pointermove', onMove)
    target.addEventListener('pointerup', onUp)
    target.addEventListener('pointercancel', onUp)
  }

  const nextColor = (): string =>
    CATEGORY_COLORS[(CATEGORY_COLORS.indexOf(category.color as (typeof CATEGORY_COLORS)[number]) + 1) % CATEGORY_COLORS.length]

  return (
    <div
      data-board-frame={category.id}
      className="absolute rounded-xl border-2"
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: collapsed ? FRAME_LABEL : rect.h,
        borderColor: `${category.color}66`,
        background: collapsed ? `${category.color}22` : `${category.color}0d`
      }}
    >
      <div
        data-board-card
        className="flex cursor-grab items-center gap-1.5 px-2 active:cursor-grabbing"
        style={{ height: FRAME_LABEL - 4 }}
        onPointerDown={startDrag}
      >
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={collapsed ? DUDU_ADE_COPY.expand : DUDU_ADE_COPY.collapse}
          title={collapsed ? DUDU_ADE_COPY.expand : DUDU_ADE_COPY.collapse}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onToggleCollapse}
        >
          {collapsed ? <ChevronRight /> : <ChevronDown />}
        </Button>
        <button
          type="button"
          className="size-3.5 shrink-0 rounded-full border border-black/10"
          style={{ background: category.color }}
          aria-label={DUDU_ADE_COPY.categoryColor}
          title={DUDU_ADE_COPY.categoryColor}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onColor(nextColor())}
        />
        {editing ? (
          <input
            autoFocus
            className="h-6 min-w-0 rounded border border-border bg-background px-1.5 text-sm font-semibold outline-none"
            defaultValue={category.name}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur()
              } else if (event.key === 'Escape') {
                setEditing(false)
              }
            }}
            onBlur={(event) => {
              setEditing(false)
              const name = event.currentTarget.value.trim()
              if (name && name !== category.name) {
                onRename(name)
              }
            }}
          />
        ) : (
          <span
            className="truncate text-sm font-semibold"
            style={{ color: category.color }}
            title={DUDU_ADE_COPY.renameHint}
            onDoubleClick={() => setEditing(true)}
          >
            {category.name}
          </span>
        )}
        <span className="shrink-0 text-2xs text-muted-foreground">{`${summary.count}개`}</span>
        <div className="flex min-w-0 items-center gap-1.5 text-2xs text-muted-foreground">
          {summary.buckets.attention > 0 ? (
            <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 text-amber-700 dark:text-amber-300">
              {`${BUCKET_LABELS.attention} ${summary.buckets.attention}`}
            </span>
          ) : null}
          {summary.buckets.working > 0 ? (
            <span className="shrink-0">{`${BUCKET_LABELS.working} ${summary.buckets.working}`}</span>
          ) : null}
          {summary.models ? <span className="truncate">{summary.models}</span> : null}
        </div>
        <div className="flex-1" />
        <div className={cn('flex shrink-0 items-center')} onPointerDown={(event) => event.stopPropagation()}>
          <Button variant="ghost" size="icon-xs" aria-label={DUDU_ADE_COPY.arrangeCategory} title={DUDU_ADE_COPY.arrangeCategory} onClick={onArrange}>
            <LayoutGrid />
          </Button>
          <Button variant="ghost" size="icon-xs" aria-label={DUDU_ADE_COPY.deleteCategory} title={DUDU_ADE_COPY.deleteCategory} onClick={onDelete}>
            <X />
          </Button>
        </div>
      </div>
      {summary.count === 0 && !collapsed ? (
        <div className="px-4 text-xs text-muted-foreground">{DUDU_ADE_COPY.emptyCategory}</div>
      ) : null}
    </div>
  )
}
