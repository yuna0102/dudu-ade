import { useEffect, useRef, useState } from 'react'
import { Maximize, Minus, Plus, RotateCcw, Settings, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import type { GraphData, GraphFilters, GraphNode } from './brain-graph'
import { createGraphView, type GraphOptions, type GraphView } from './graph-view'

/** Obsidian's own starting values. */
export const GRAPH_OPTIONS: GraphOptions = {
  fade: 0,
  node: 1,
  line: 1,
  center: 0.52,
  repel: 10,
  link: 1,
  distance: 250
}
export const GRAPH_FILTERS: GraphFilters = {
  search: '',
  tags: false,
  attachments: true,
  orphans: true,
  topics: true,
  colors: true
}

/** The drawing alone; the full graph and the small one beside a note share it. */
export function GraphCanvas({
  data,
  options = GRAPH_OPTIONS,
  lit = null,
  marked = null,
  onOpen,
  viewRef,
  className,
  covered = 0
}: {
  data: GraphData
  options?: GraphOptions
  lit?: readonly string[] | null
  marked?: string | null
  onOpen: (node: GraphNode) => void
  viewRef?: React.RefObject<GraphView | null>
  className?: string
  covered?: number
}): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<GraphView | null>(null)
  const latest = useRef({ onOpen, options })
  latest.current = { onOpen, options }
  useEffect(() => {
    if (!canvas.current) {
      return
    }
    const made = createGraphView(
      canvas.current,
      latest.current.options,
      (node) => latest.current.onOpen(node),
      covered
    )
    view.current = made
    if (viewRef) {
      viewRef.current = made
    }
    return () => {
      view.current = null
      made.stop()
    }
  }, [viewRef, covered])
  useEffect(() => view.current?.setData(data), [data])
  useEffect(() => view.current?.setOptions(options), [options])
  useEffect(() => view.current?.light(lit), [lit])
  useEffect(() => view.current?.mark(marked), [marked, data])
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label="자료 그래프. 같은 자료를 왼쪽 목록에서도 열 수 있습니다"
      className={cn('size-full touch-none', className)}
    />
  )
}

const SLIDERS: {
  title: string
  rows: { key: keyof GraphOptions; label: string; min: number; max: number; step: number }[]
}[] = [
  {
    title: '표시',
    rows: [
      { key: 'fade', label: '글자가 보이기 시작하는 정도', min: -3, max: 3, step: 0.1 },
      { key: 'node', label: '점 크기', min: 0.3, max: 4, step: 0.1 },
      { key: 'line', label: '선 굵기', min: 0.3, max: 4, step: 0.1 }
    ]
  },
  {
    title: '힘',
    rows: [
      { key: 'center', label: '가운데로 모으기', min: 0, max: 1, step: 0.02 },
      { key: 'repel', label: '서로 밀어내기', min: 0, max: 20, step: 0.5 },
      { key: 'link', label: '이어진 것끼리 당기기', min: 0, max: 1, step: 0.02 },
      { key: 'distance', label: '선 길이', min: 30, max: 500, step: 10 }
    ]
  }
]
const TOGGLES: { key: Exclude<keyof GraphFilters, 'search'>; label: string }[] = [
  { key: 'topics', label: '주제' },
  { key: 'tags', label: '태그' },
  { key: 'attachments', label: '이미지, 영상, PDF' },
  { key: 'orphans', label: '이어지지 않은 자료' },
  { key: 'colors', label: '주제별 색' }
]

/** Filters, display and forces, folded behind a gear as in Obsidian. */
export function GraphSettings({
  filters,
  options,
  onFilters,
  onOptions,
  view
}: {
  filters: GraphFilters
  options: GraphOptions
  onFilters: (filters: GraphFilters) => void
  onOptions: (options: GraphOptions) => void
  view: React.RefObject<GraphView | null>
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const small = 'text-[13px] text-muted-foreground'
  return (
    <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2">
      {open ? (
        <div
          role="group"
          aria-label="그래프 설정"
          className="brain-plain flex max-h-[70vh] w-64 flex-col gap-4 overflow-y-auto scrollbar-sleek rounded-lg border border-border bg-popover p-3 shadow-lg"
        >
          <div className="flex items-center gap-1">
            <span className="flex-1 text-[13px] font-semibold">필터</span>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="처음 설정으로"
              title="처음 설정으로"
              onClick={() => {
                onFilters(GRAPH_FILTERS)
                onOptions(GRAPH_OPTIONS)
              }}
            >
              <RotateCcw />
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="그래프 설정 닫기"
              title="닫기"
              onClick={() => setOpen(false)}
            >
              <X />
            </Button>
          </div>
          <input
            value={filters.search}
            aria-label="그래프에서 찾기"
            placeholder="이름이나 #태그로 찾기"
            onChange={(event) => onFilters({ ...filters, search: event.target.value })}
            className="-mt-2 h-8 rounded-md border border-border bg-background px-2.5 text-[13px] outline-none focus:border-ring"
          />
          <div className="flex flex-col gap-2">
            {TOGGLES.map(({ key, label }) => (
              <label key={key} className={cn('flex items-center justify-between', small)}>
                {label}
                <Switch
                  checked={filters[key]}
                  onCheckedChange={(checked) => onFilters({ ...filters, [key]: checked })}
                />
              </label>
            ))}
          </div>
          {SLIDERS.map(({ title, rows }) => (
            <div key={title} className="flex flex-col gap-3 border-t border-border pt-3">
              <span className="text-[13px] font-semibold">{title}</span>
              {rows.map(({ key, label, min, max, step }) => (
                <div key={key} className={cn('flex flex-col gap-2', small)}>
                  {label}
                  <Slider
                    min={min}
                    max={max}
                    step={step}
                    value={[options[key]]}
                    thumbLabels={[label]}
                    onValueChange={([value]) => onOptions({ ...options, [key]: value })}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="그래프 설정"
          title="그래프 설정"
          data-guide="brain-settings"
          onClick={() => setOpen(true)}
        >
          <Settings />
        </Button>
      )}
      {open ? null : (
        <div className="flex flex-col">
          {(
            [
              ['확대', Plus, () => view.current?.zoom(1.4)],
              ['축소', Minus, () => view.current?.zoom(0.7)],
              ['전체 보기', Maximize, () => view.current?.fit()]
            ] as const
          ).map(([label, Icon, onClick]) => (
            <Button
              key={label}
              variant="ghost"
              size="icon-sm"
              aria-label={label}
              title={label}
              onClick={onClick}
            >
              <Icon />
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
