import { memo } from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { BoardAssetCardRecord } from './board-layout-state'
import { AssetPreview, assetDisplayName, assetKindLabel } from './AssetPreview'
import { openCollectedAsset } from './asset-actions'
import { BoardCardFrame } from './BoardCardFrame'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { useDuduAdeStore, type CollectedAsset } from './dudu-ade-store'

export const BoardAssetCard = memo(function BoardAssetCard({
  asset,
  card,
  zoom
}: {
  asset: CollectedAsset
  card: BoardAssetCardRecord
  zoom: number
}): React.JSX.Element {
  const setAssetCard = useDuduAdeStore((s) => s.setAssetCard)
  const removeAssetCard = useDuduAdeStore((s) => s.removeAssetCard)
  const sourceLabel = asset.source.terminalTitle || asset.source.branch
  return (
    <BoardCardFrame
      geometry={card}
      zoom={zoom}
      onCommit={(next) => setAssetCard(asset.id, next)}
      onRemove={() => removeAssetCard(asset.id)}
      icon={
        <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-3xs text-muted-foreground">
          {assetKindLabel(asset.kind)}
        </span>
      }
      title={assetDisplayName(asset)}
      subtitle={sourceLabel ?? undefined}
      actions={
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={DUDU_ADE_COPY.open}
          title={DUDU_ADE_COPY.open}
          onClick={() => openCollectedAsset(asset)}
        >
          <ExternalLink />
        </Button>
      }
    >
      <AssetPreview asset={asset} detailed className="h-full w-full" />
    </BoardCardFrame>
  )
})
