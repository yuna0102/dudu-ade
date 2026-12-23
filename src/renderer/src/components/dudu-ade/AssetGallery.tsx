import { useState } from 'react'
import {
  Copy,
  ExternalLink,
  LayoutDashboard,
  Pin,
  PinOff,
  Search,
  SquareTerminal,
  Trash2
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { CollectedAssetKind } from './asset-path-extraction'
import { AssetMenu } from './AssetMenu'
import { AssetName } from './AssetName'
import { AssetPreview, assetKindLabel } from './AssetPreview'
import { copyAssetLocation, openCollectedAsset } from './asset-actions'
import { assetSourceTerminalKey } from './asset-source-filter'
import { formatClockKo, formatRelativeKo, useNowEveryMinute } from './asset-time-label'
import { assetCardKey } from './board-layout-state'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore, type CollectedAsset } from './dudu-ade-store'

const KIND_FILTERS: (CollectedAssetKind | 'all')[] = [
  'all',
  'image',
  'markdown',
  'html',
  'pdf',
  'video',
  'document',
  'artifact-link'
]

function goToCard(key: string): void {
  const store = useDuduAdeStore.getState()
  store.openPanel('board')
  store.focusCard(key)
}

function addToBoard(asset: CollectedAsset): void {
  const key = assetCardKey(asset.id)
  const store = useDuduAdeStore.getState()
  if (store.board.cards[key]) {
    goToCard(key)
    return
  }
  store.addAssetCard(asset.id)
  toast.success(DUDU_ADE_COPY.assetAdded, {
    action: { label: DUDU_ADE_COPY.assetSeeOnBoard, onClick: () => goToCard(key) }
  })
}

function IconAction({
  label,
  onClick,
  children
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={label} onClick={onClick}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function AssetTile({
  asset,
  isNew,
  pinned,
  onBoard,
  now
}: {
  asset: CollectedAsset
  isNew: boolean
  pinned: boolean
  onBoard: boolean
  now: number
}): React.JSX.Element {
  const forgetAsset = useDuduAdeStore((s) => s.forgetAsset)
  const togglePinAsset = useDuduAdeStore((s) => s.togglePinAsset)
  const setPreviewAsset = useDuduAdeStore((s) => s.setPreviewAsset)
  const sourceLabel =
    asset.source.terminalTitle || asset.source.branch || DUDU_ADE_COPY.sourceUnknown
  return (
    <AssetMenu asset={asset}>
      <div className="group flex flex-col overflow-hidden rounded-lg border border-border bg-card">
        <button
          type="button"
          className="relative block h-40 w-full cursor-pointer border-b border-border"
          onClick={() => setPreviewAsset(asset.id)}
          aria-label={`${DUDU_ADE_COPY.previewLarge}: ${asset.location}`}
        >
          <AssetPreview asset={asset} className="h-full w-full" />
          {isNew ? (
            <span className="absolute top-2 right-2 rounded bg-primary px-1.5 text-2xs text-primary-foreground">
              {DUDU_ADE_COPY.newBadge}
            </span>
          ) : null}
        </button>
        <div className="flex min-w-0 flex-col gap-1 p-2.5">
          <div className="flex min-w-0 items-center gap-1.5" title={asset.location}>
            <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-3xs text-muted-foreground">
              {assetKindLabel(asset.kind)}
            </span>
            <AssetName asset={asset} className="text-xs font-medium" />
          </div>
          <button
            type="button"
            className="flex min-w-0 items-center gap-1 text-left text-2xs text-muted-foreground hover:text-foreground"
            title={DUDU_ADE_COPY.goToSource}
            onClick={() => goToCard(assetSourceTerminalKey(asset))}
          >
            <SquareTerminal className="size-3 shrink-0" />
            <span className="truncate">{sourceLabel}</span>
          </button>
          <div className="flex items-center justify-between">
            <span
              className="text-2xs text-muted-foreground"
              title={formatClockKo(asset.firstSeenAt)}
            >
              {formatRelativeKo(asset.firstSeenAt, now)}
            </span>
            <div className="flex items-center opacity-70 group-hover:opacity-100">
              <IconAction
                label={pinned ? DUDU_ADE_COPY.unpin : DUDU_ADE_COPY.pin}
                onClick={() => togglePinAsset(asset.id)}
              >
                {pinned ? <PinOff /> : <Pin />}
              </IconAction>
              <IconAction
                label={onBoard ? DUDU_ADE_COPY.assetSeeOnBoard : DUDU_ADE_COPY.addToBoard}
                onClick={() => addToBoard(asset)}
              >
                <LayoutDashboard className={cn(onBoard && 'text-foreground')} />
              </IconAction>
              <IconAction label={DUDU_ADE_COPY.open} onClick={() => openCollectedAsset(asset)}>
                <ExternalLink />
              </IconAction>
              <IconAction
                label={DUDU_ADE_COPY.copyPath}
                onClick={() => void copyAssetLocation(asset)}
              >
                <Copy />
              </IconAction>
              <IconAction label={DUDU_ADE_COPY.forget} onClick={() => forgetAsset(asset.id)}>
                <Trash2 />
              </IconAction>
            </div>
          </div>
        </div>
      </div>
    </AssetMenu>
  )
}

/** The Brain's files as a list, for finding one by name, kind or freshness. */
export function AssetGallery({
  isShown
}: {
  isShown: (asset: CollectedAsset) => boolean
}): React.JSX.Element {
  const all = useDuduAdeStore((s) => s.assets)
  const assets = all.filter(isShown)
  const board = useDuduAdeStore((s) => s.board)
  const dock = useDuduAdeStore((s) => s.dock)
  const setDock = useDuduAdeStore((s) => s.setDock)
  const [filter, setFilter] = useState<CollectedAssetKind | 'all'>('all')
  const [scope, setScope] = useState<'all' | 'new' | 'pinned'>('all')
  const [query, setQuery] = useState('')
  const now = useNowEveryMinute()
  const isNew = (asset: CollectedAsset): boolean => asset.firstSeenAt > dock.seenAt
  const isPinned = (asset: CollectedAsset): boolean => dock.pinnedIds.includes(asset.id)
  const newCount = assets.filter(isNew).length
  const inScope = assets.filter((asset) =>
    scope === 'new' ? isNew(asset) : scope === 'pinned' ? isPinned(asset) : true
  )
  const needle = query.trim().toLowerCase()
  const visible = inScope
    .filter((asset) => filter === 'all' || asset.kind === filter)
    .filter(
      (asset) =>
        !needle ||
        [
          asset.location,
          asset.source.terminalTitle ?? '',
          board.assetMeta?.[asset.id]?.name ?? ''
        ].some((text) => text.toLowerCase().includes(needle))
    )
    .toSorted((a, b) => Number(isPinned(b)) - Number(isPinned(a)))

  return (
    <div className="relative flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border px-4 py-2">
          <div className="flex h-7 w-64 items-center gap-1.5 rounded-md border border-border bg-background px-2 focus-within:border-ring">
            <Search className="size-3.5 text-muted-foreground" />
            <input
              className="min-w-0 flex-1 bg-transparent text-xs outline-none"
              placeholder={DUDU_ADE_COPY.searchAssets}
              aria-label={DUDU_ADE_COPY.searchAssets}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          {(
            [
              ['new', DUDU_ADE_COPY.assetsNew, newCount],
              ['pinned', DUDU_ADE_COPY.assetsPinned, assets.filter(isPinned).length]
            ] as const
          ).map(([id, label, count]) => (
            <Button
              key={id}
              variant={scope === id ? 'secondary' : 'ghost'}
              size="xs"
              aria-pressed={scope === id}
              disabled={count === 0 && scope !== id}
              onClick={() => setScope(scope === id ? 'all' : id)}
            >
              {label}
              <span className="text-muted-foreground">{count}</span>
            </Button>
          ))}
          <span className="mx-1 h-4 w-px bg-border" aria-hidden />
          {KIND_FILTERS.map((kind) => {
            const count =
              kind === 'all'
                ? inScope.length
                : inScope.filter((asset) => asset.kind === kind).length
            return kind !== 'all' && kind !== filter && count === 0 ? null : (
              <Button
                key={kind}
                variant={filter === kind ? 'secondary' : 'ghost'}
                size="xs"
                aria-pressed={filter === kind}
                onClick={() => setFilter(kind)}
              >
                {kind === 'all' ? DUDU_ADE_COPY.filterAll : assetKindLabel(kind)}
                <span className="text-muted-foreground">{count}</span>
              </Button>
            )
          })}
          <div className="flex-1" />
          {newCount > 0 ? (
            <Button variant="ghost" size="xs" onClick={() => setDock({ seenAt: Date.now() })}>
              {DUDU_ADE_COPY.markAllSeen}
            </Button>
          ) : null}
        </div>
        {visible.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-8 text-center text-sm text-muted-foreground">
            {assets.length === 0 ? DUDU_ADE_COPY.assetsEmpty : DUDU_ADE_COPY.assetsNoMatch}
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek p-4">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
              {visible.map((asset) => (
                <AssetTile
                  key={asset.id}
                  asset={asset}
                  isNew={isNew(asset)}
                  pinned={isPinned(asset)}
                  onBoard={!!board.cards[assetCardKey(asset.id)]}
                  now={now}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
