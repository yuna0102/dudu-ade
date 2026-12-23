import { useState } from 'react'
import {
  Import,
  LayoutGrid,
  PanelLeft,
  RefreshCw,
  SquarePen,
  Waypoints,
  X,
  type LucideIcon
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { scanTerminalsForAssets } from './use-asset-scanner'

export function RibbonButton({
  label,
  icon: Icon,
  onClick,
  on,
  guide,
  busy
}: {
  label: string
  icon: LucideIcon
  onClick: () => void
  on?: boolean
  guide?: string
  busy?: boolean
}): React.JSX.Element {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      aria-pressed={on}
      data-guide={guide}
      disabled={busy}
      onClick={onClick}
      className={cn('text-muted-foreground', on && 'bg-foreground/10 text-foreground')}
    >
      <Icon className={cn(busy && 'animate-spin')} />
    </Button>
  )
}

/** The narrow strip of actions at the far left. */
export function BrainRibbon({
  treeOpen,
  onTree,
  shown,
  onShow,
  onNote,
  onImport,
  onCollected
}: {
  treeOpen: boolean
  onTree: () => void
  shown: string
  onShow: (view: 'graph' | 'gallery') => void
  onNote: () => void
  onImport: () => void
  onCollected: () => Promise<void>
}): React.JSX.Element {
  const [scanning, setScanning] = useState(false)
  return (
    <div className="flex w-11 shrink-0 flex-col items-center gap-1 border-r border-border bg-sidebar py-2">
      <RibbonButton
        label={treeOpen ? '자료 목록 접기' : '자료 목록 펼치기'}
        icon={PanelLeft}
        onClick={onTree}
      />
      <span className="my-1 h-px w-5 bg-border" />
      <RibbonButton
        label="그래프 보기"
        icon={Waypoints}
        on={shown === 'graph'}
        onClick={() => onShow('graph')}
      />
      <RibbonButton
        label="썸네일로 보기"
        icon={LayoutGrid}
        on={shown === 'gallery'}
        onClick={() => onShow('gallery')}
      />
      <RibbonButton label="새 노트" icon={SquarePen} onClick={onNote} />
      <RibbonButton
        label="Finder에서 자료 가져오기"
        icon={Import}
        guide="brain-import"
        onClick={onImport}
      />
      <RibbonButton
        label="터미널에서 새 자료 모으기"
        icon={RefreshCw}
        busy={scanning}
        onClick={() => {
          setScanning(true)
          void scanTerminalsForAssets({ force: true })
            .then(onCollected)
            .finally(() => setScanning(false))
        }}
      />
    </div>
  )
}

export function BrainTab({
  name,
  on,
  onOpen,
  onClose
}: {
  name: string
  on: boolean
  onOpen: () => void
  onClose?: () => void
}): React.JSX.Element {
  return (
    <div
      className={cn(
        'group flex h-8 min-w-0 max-w-52 flex-1 items-center gap-1 rounded-t-lg pr-1 pl-3 text-[13px]',
        on ? 'bg-background text-foreground' : 'text-muted-foreground hover:bg-foreground/6'
      )}
    >
      <button
        type="button"
        role="tab"
        aria-selected={on}
        title={name}
        onClick={onOpen}
        className="h-full min-w-0 flex-1 truncate text-left"
      >
        {name}
      </button>
      {onClose ? (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`${name} 닫기`}
          title="닫기"
          onClick={onClose}
          className={cn(!on && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100')}
        >
          <X />
        </Button>
      ) : null}
    </div>
  )
}
