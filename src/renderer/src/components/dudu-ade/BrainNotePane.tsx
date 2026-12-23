import { useMemo } from 'react'
import { ExternalLink, Sparkles, SquareTerminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { openCollectedAsset } from './asset-actions'
import { assetSourceTerminalKey } from './asset-source-filter'
import { formatRelativeKo } from './asset-time-label'
import { AssetPreview, assetKindLabel } from './AssetPreview'
import { BoardArtifactWebview } from './BoardArtifactWebview'
import { BoardMarkdownBody } from './BoardMarkdownBody'
import type { BrainTree } from './brain-folders'
import { graphAround, type GraphData } from './brain-graph'
import { useBrainStore } from './brain-store'
import { GraphCanvas } from './BrainGraph'
import { useDuduAdeStore, type CollectedAsset } from './dudu-ade-store'

/** The open file itself: notes can be edited here, everything else is shown. */
export function BrainNoteBody({
  asset,
  editable
}: {
  asset: CollectedAsset
  /** Notes in the results folder; others are only read. */
  editable: boolean
}): React.JSX.Element {
  if (asset.kind === 'artifact-link') {
    return (
      <BoardArtifactWebview
        url={asset.location}
        onTitle={(title) => useDuduAdeStore.getState().setAssetTitle(asset.id, title)}
      />
    )
  }
  if (asset.kind === 'markdown' && editable) {
    return (
      <div className="mx-auto h-full w-full max-w-3xl">
        <BoardMarkdownBody filePath={asset.location} />
      </div>
    )
  }
  if (asset.kind === 'document') {
    return (
      <div className="grid h-full place-items-center">
        <Button variant="outline" onClick={() => openCollectedAsset(asset)}>
          <ExternalLink />
          기본 앱으로 열기
        </Button>
      </div>
    )
  }
  return (
    <AssetPreview
      asset={asset}
      full
      className={asset.kind === 'markdown' ? 'mx-auto h-full max-w-3xl' : 'size-full'}
    />
  )
}

function Section({
  title,
  count,
  children
}: {
  title: string
  count?: number
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="flex items-center text-xs font-semibold text-muted-foreground">
        <span className="flex-1">{title}</span>
        {count === undefined ? null : <span className="tabular-nums">{count}</span>}
      </h3>
      {children}
    </section>
  )
}

const ROW =
  'truncate rounded-md px-2 py-1 text-left text-[13px] text-foreground/85 hover:bg-foreground/8 hover:text-foreground'

/** Beside an open file: its own small graph, what links to it, its topics and tags. */
export function BrainNoteSide({
  asset,
  graph,
  tree,
  words,
  now,
  onNode,
  onTag,
  onUse
}: {
  asset: CollectedAsset
  graph: GraphData
  tree: BrainTree
  words: readonly string[]
  now: number
  onNode: (id: string) => void
  onTag: (word: string) => void
  onUse: () => void
}): React.JSX.Element {
  const placeAsset = useBrainStore((s) => s.placeAsset)
  const around = useMemo(() => graphAround(graph, asset.id), [graph, asset.id])
  const files = around.nodes.filter((node) => node.kind === 'file' && node.id !== asset.id)
  const also = (tree.also.get(asset.id) ?? []).flatMap(
    (id) => tree.folders.find((folder) => folder.id === id) ?? []
  )
  return (
    <aside
      aria-label="이어진 자료"
      className="flex w-72 shrink-0 flex-col gap-4 overflow-y-auto scrollbar-sleek border-l border-border p-3"
    >
      <div className="h-52 shrink-0 overflow-hidden rounded-lg border border-border">
        <GraphCanvas data={around} marked={asset.id} onOpen={(node) => onNode(node.id)} />
      </div>
      <Section title="백링크" count={files.length}>
        {files.length === 0 ? (
          <p className="px-2 text-[13px] text-muted-foreground">이어진 자료가 없습니다</p>
        ) : (
          files.map((node) => (
            <button
              key={node.id}
              type="button"
              title={node.name}
              className={ROW}
              onClick={() => onNode(node.id)}
            >
              {node.name}
            </button>
          ))
        )}
      </Section>
      <Section title="주제">
        <select
          value={tree.folderOf.get(asset.id)}
          aria-label="주제 바꾸기"
          onChange={(event) => placeAsset(asset.id, event.target.value)}
          className="h-8 rounded-md border border-border bg-background px-2 text-[13px]"
        >
          {tree.folders
            .filter((entry) => !entry.parentId)
            .flatMap((top) => [top, ...tree.folders.filter((sub) => sub.parentId === top.id)])
            .map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.parentId ? `\u00a0\u00a0\u00a0${entry.name}` : entry.name}
              </option>
            ))}
        </select>
        {also.map((topic) => (
          <button key={topic.id} type="button" className={ROW} onClick={() => onNode(topic.id)}>
            {topic.name}
          </button>
        ))}
      </Section>
      {words.length > 0 ? (
        <Section title="태그">
          <div className="flex flex-wrap gap-1.5 pt-1">
            {words.map((word) => (
              <button
                key={word}
                type="button"
                title="이 태그의 자료를 그래프에서 보기"
                onClick={() => onTag(word)}
                className="rounded-full bg-ring/15 px-2.5 py-0.5 text-xs text-ring hover:bg-ring/25"
              >
                #{word}
              </button>
            ))}
          </div>
        </Section>
      ) : null}
      <Section title="정보">
        <p className="px-2 text-[13px] text-muted-foreground">
          {assetKindLabel(asset.kind)}, {formatRelativeKo(asset.firstSeenAt, now)}
        </p>
        {asset.location.startsWith('/') ? (
          <p className="truncate px-2 text-[13px] text-muted-foreground" title={asset.location}>
            {asset.location.split('/').slice(-3, -1).join('/')}
          </p>
        ) : null}
        {asset.source.worktreeId ? (
          <button
            type="button"
            title="이 자료를 만든 창으로 이동"
            className={`${ROW} flex items-center gap-1.5`}
            onClick={() => {
              const store = useDuduAdeStore.getState()
              store.openPanel('board')
              store.focusCard(assetSourceTerminalKey(asset))
            }}
          >
            <SquareTerminal className="size-3.5 shrink-0" />
            <span className="truncate">{asset.source.terminalTitle || '터미널'}</span>
          </button>
        ) : null}
      </Section>
      <Button size="sm" className="mt-auto" onClick={onUse}>
        <Sparkles />이 자료로 일 맡기기
      </Button>
    </aside>
  )
}
