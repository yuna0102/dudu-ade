import { useState } from 'react'
import { ChevronDown, ChevronUp, Map as MapIcon } from 'lucide-react'
import type { WorktreeStatus } from '@/lib/worktree-status'
import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import { boundsOf, type BoardRect } from './board-layout-state'
import { DUDU_ADE_COPY } from './dudu-ade-copy'

export type MissionMapItem = {
  key: string
  title: string
  status: WorktreeStatus | undefined
  unread?: boolean
  model: TerminalAgentModel | undefined
}

export type MissionMapGroup = { id: string; name: string; color: string; items: MissionMapItem[] }

const MAP_W = 220
const MAP_H = 120

/** Corner minimap that jumps the board; the windows' states are in BoardStatusDock. */
export function BoardMissionMap({
  rects,
  viewportRect,
  onJump
}: {
  rects: { rect: BoardRect; color: string }[]
  viewportRect: BoardRect
  onJump: (point: { x: number; y: number }) => void
}): React.JSX.Element {
  const [open, setOpen] = useState(true)
  const world = boundsOf([...rects.map((entry) => entry.rect), viewportRect]) ?? viewportRect
  const scale = Math.min(MAP_W / Math.max(1, world.w), MAP_H / Math.max(1, world.h))
  const toMap = (rect: BoardRect): BoardRect => ({
    x: (rect.x - world.x) * scale,
    y: (rect.y - world.y) * scale,
    w: Math.max(1, rect.w * scale),
    h: Math.max(1, rect.h * scale)
  })
  const viewportOnMap = toMap(viewportRect)

  return (
    <div
      data-board-ui
      data-guide="minimap"
      className="absolute right-3 bottom-3 z-10 flex w-[244px] flex-col overflow-hidden rounded-lg border border-border bg-card/95 shadow-xs"
      onPointerDown={(event) => event.stopPropagation()}
      data-board-card-body
    >
      <button
        type="button"
        aria-expanded={open}
        className="flex h-8 shrink-0 items-center gap-1.5 px-2 text-xs"
        onClick={() => setOpen((value) => !value)}
      >
        <MapIcon className="size-3.5 text-muted-foreground" />
        <span className="flex-1 text-left font-medium">{DUDU_ADE_COPY.minimap}</span>
        {open ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
      </button>
      {open ? (
        <svg
          width={MAP_W}
          height={MAP_H}
          className="mx-3 mb-2 cursor-pointer rounded border border-border bg-muted/30"
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            onJump({
              x: world.x + (event.clientX - box.left) / scale,
              y: world.y + (event.clientY - box.top) / scale
            })
          }}
          role="img"
          aria-label={DUDU_ADE_COPY.minimap}
        >
          {rects.map(({ rect, color }, index) => {
            const mapped = toMap(rect)
            return (
              <rect
                key={index}
                {...{ x: mapped.x, y: mapped.y, width: mapped.w, height: mapped.h }}
                fill={color}
                fillOpacity={0.35}
                rx={1}
              />
            )
          })}
          <rect
            x={viewportOnMap.x}
            y={viewportOnMap.y}
            width={viewportOnMap.w}
            height={viewportOnMap.h}
            fill="none"
            stroke="currentColor"
            strokeWidth={1}
            className="text-foreground"
          />
        </svg>
      ) : null}
    </div>
  )
}
