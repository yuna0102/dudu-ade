import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, PanelRight } from 'lucide-react'
import { toast } from 'sonner'
import { HIDDEN_TOPIC } from '../../../../shared/dudu-ade-brain-topics'
import { cn } from '@/lib/utils'
import { AssetGallery } from './AssetGallery'
import { AssetLightbox } from './AssetLightbox'
import { assetDisplayName } from './AssetPreview'
import { useNowEveryMinute } from './asset-time-label'
import { BrainAnswerCard } from './BrainAnswerCard'
import { buildBrainTree, LOOSE_FOLDER, searchBrain } from './brain-folders'
import { BrainFolderTree, type TreeFile } from './BrainFolderTree'
import { buildGraph } from './brain-graph'
import { GRAPH_FILTERS, GRAPH_OPTIONS, GraphCanvas, GraphSettings } from './BrainGraph'
import { relatedFinder } from './brain-links'
import { BrainNoteDialog } from './BrainNoteDialog'
import { BrainRibbon, BrainTab, RibbonButton } from './BrainRibbon'
import { BrainNoteBody, BrainNoteSide } from './BrainNotePane'
import { useBrainStore } from './brain-store'
import { useCommandBar } from './command-bar-store'
import { useDuduAdeStore, type CollectedAsset } from './dudu-ade-store'
import { GlowComposer } from './GlowComposer'
import type { GraphView } from './graph-view'
import { sortBrain } from './sort-brain'
import { useBrainAnswer } from './use-brain-answer'
import { useBrainImport } from './use-brain-import'
import { useSavedState } from './use-saved-state'

const FOUND = 24
const NOTHING_FILED = {}

const isTemporary = (asset: CollectedAsset): boolean => /^(\/private)?\/tmp\//.test(asset.location)
const badgeOf = (asset: CollectedAsset): string | null =>
  asset.kind === 'markdown'
    ? null
    : asset.kind === 'artifact-link'
      ? '웹'
      : (asset.location.split('.').pop() ?? null)

const byName = new Intl.Collator('ko', { numeric: true })

/** Brain: everything the windows made, laid out as Obsidian does: files, graph and notes in tabs, links beside. */
export function BrainPanel(): React.JSX.Element {
  const allAssets = useDuduAdeStore((s) => s.assets)
  const metas = useDuduAdeStore((s) => s.board.assetMeta)
  const titles = useDuduAdeStore((s) => s.assetTitles)
  const edits = useBrainStore((s) => s.edits)
  const sorting = useBrainStore((s) => s.sorting)
  const progress = useBrainStore((s) => s.progress)
  const [treeOpen, setTreeOpen] = useSavedState('brain-tree-open', true)
  const [sideOpen, setSideOpen] = useSavedState('brain-side-open', true)
  const [filters, setFilters] = useSavedState('brain-graph-filters', GRAPH_FILTERS)
  const [options, setOptions] = useSavedState('brain-graph-options', GRAPH_OPTIONS)
  const [tabs, setTabs] = useState<string[]>([])
  /** The open file's id, or one of the two views. */
  const [shown, setShown] = useState<string>('graph')
  const [folder, setFolder] = useState<string | null>(null)
  const [question, setQuestion] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const [outRoot, setOutRoot] = useState<string | null>(null)
  const now = useNowEveryMinute()
  const view = useRef<GraphView | null>(null)

  const filed = sorting?.filed ?? NOTHING_FILED
  // Scratch files and files no longer on disk stay on their cards but are not knowledge.
  const isKnowledge = useCallback(
    (asset: CollectedAsset): boolean =>
      !asset.missing && !isTemporary(asset) && sorting?.filed[asset.id]?.topic !== HIDDEN_TOPIC,
    [sorting]
  )
  const assets = useMemo(() => allAssets.filter(isKnowledge), [allAssets, isKnowledge])
  const looseName = progress ? '아직 읽는 중' : '분류 안 함'
  const tree = useMemo(
    () => buildBrainTree(assets, edits, sorting, looseName),
    [assets, edits, sorting, looseName]
  )
  const names = useMemo(
    () =>
      new Map(
        assets.map((asset) => [
          asset.id,
          metas?.[asset.id]?.name ||
            titles[asset.id] ||
            sorting?.filed[asset.id]?.title ||
            assetDisplayName(asset).replace(/\.md$/, '')
        ])
      ),
    [assets, metas, titles, sorting]
  )
  const byId = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets])
  const treeFiles = useMemo(() => {
    const inside = new Map<string, TreeFile[]>()
    for (const asset of assets) {
      const place = tree.folderOf.get(asset.id) ?? LOOSE_FOLDER
      const file = { id: asset.id, name: names.get(asset.id) ?? '', badge: badgeOf(asset) }
      inside.set(place, [...(inside.get(place) ?? []), file])
    }
    for (const list of inside.values()) {
      list.sort((a, b) => byName.compare(a.name, b.name))
    }
    return inside
  }, [assets, tree, names])
  const related = useMemo(() => relatedFinder([...names.keys()], filed), [names, filed])
  const graph = useMemo(
    () => buildGraph(assets, names, tree, filed, related, filters),
    [assets, names, tree, filed, related, filters]
  )
  const placeName = (id: string): string => {
    const place = tree.folders.find((entry) => entry.id === tree.folderOf.get(id))
    const parent = tree.folders.find((entry) => entry.id === place?.parentId)
    return [parent?.name, place?.name].filter(Boolean).join(' / ')
  }
  const search = (text: string): string[] =>
    searchBrain(
      text,
      assets.map((asset) => ({
        id: asset.id,
        text: [
          names.get(asset.id),
          asset.location,
          placeName(asset.id),
          ...(tree.also.get(asset.id) ?? []),
          ...(filed[asset.id]?.words ?? []),
          asset.source.terminalTitle ?? ''
        ].join(' '),
        at: asset.firstSeenAt
      })),
      FOUND
    ).map((file) => file.id)
  const { answer, ask, show, close } = useBrainAnswer(search, byId, names)

  useEffect(() => {
    void window.api.shell
      .duduAdeReadOutIndex?.()
      .then((index) => setOutRoot(index.outRoot))
      .catch(() => undefined)
  }, [])
  const read = async (again: boolean): Promise<void> => {
    const problem = await sortBrain(
      assets.map(({ id, location }) => ({ id, name: names.get(id) ?? location, path: location })),
      again
    )
    if (problem) {
      toast.error(`${problem}. 자료 목록 위의 반짝이 버튼으로 다시 정리할 수 있습니다`)
    }
  }
  // New files are read when the Brain opens, not while the user works elsewhere.
  const started = useRef(false)
  useEffect(() => {
    if (!started.current && assets.length > 0) {
      started.current = true
      void read(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, [assets.length])

  const openFile = (id: string): void => {
    if (byId.has(id)) {
      setTabs((before) => (before.includes(id) ? before : [...before, id]))
      setShown(id)
    }
  }
  const closeTab = (id: string): void => {
    const rest = tabs.filter((tab) => tab !== id)
    setTabs(rest)
    if (shown === id) {
      setShown(rest[Math.min(tabs.indexOf(id), rest.length - 1)] ?? 'graph')
    }
  }
  /** A topic or tag lights its files in the graph. */
  const openNode = (id: string): void => {
    if (byId.has(id)) {
      openFile(id)
    } else if (id.startsWith('tag:')) {
      setFilters({ ...filters, search: `#${id.slice(4)}` })
      setShown('graph')
    } else {
      close()
      setFolder(id === folder ? null : id)
      setShown('graph')
    }
  }
  const startWith = (ids: readonly string[]): void =>
    useCommandBar.getState().openBar(
      '',
      ids.flatMap((id) => {
        const asset = byId.get(id)
        return asset ? [{ name: names.get(id) ?? asset.location, path: asset.location }] : []
      })
    )
  const bring = useBrainImport((ids, linked) => {
    setShown('graph')
    setFolder(null)
    show({
      question: '가져온 자료',
      text:
        linked === ids.length
          ? `자료 ${linked}개를 내용에 맞는 주제에 연결했습니다`
          : `자료 ${ids.length}개를 가져와 ${linked}개를 주제에 연결했습니다. 나머지는 맞는 주제가 없어 "분류 안 함"에 두었습니다`,
      ids,
      thinking: false
    })
  })
  const lit = useMemo(() => {
    if (answer?.ids.length) {
      return answer.ids
    }
    if (!folder) {
      return null
    }
    const inside = new Set([
      folder,
      ...tree.folders.filter((entry) => entry.parentId === folder).map((entry) => entry.id)
    ])
    return [...inside, ...[...tree.folderOf].filter(([, at]) => inside.has(at)).map(([id]) => id)]
  }, [answer, folder, tree])

  const current = byId.get(shown)
  return (
    <div className="dark brain-plain relative flex h-full min-h-0 bg-background" {...bring.drop}>
      {bring.over ? (
        <div className="pointer-events-none absolute inset-3 z-20 grid place-items-center rounded-2xl border-2 border-dashed border-ring bg-background/80 text-lg font-semibold">
          놓으면 내용을 읽고 맞는 주제에 연결합니다
        </div>
      ) : null}
      <BrainRibbon
        treeOpen={treeOpen}
        onTree={() => setTreeOpen(!treeOpen)}
        shown={shown}
        onShow={setShown}
        onNote={() => setNoteOpen(true)}
        onImport={() => void bring.pick()}
        onCollected={() => read(false)}
      />
      {treeOpen ? (
        <div className="flex w-64 shrink-0 flex-col border-r border-border bg-sidebar p-2">
          <BrainFolderTree
            tree={tree}
            total={assets.length}
            selected={folder}
            onSelect={(id) => {
              close()
              setFolder(id)
            }}
            busy={progress !== null}
            onSortAgain={() => void read(true)}
            files={treeFiles}
            openFile={shown}
            onFile={openFile}
            onNote={() => setNoteOpen(true)}
          />
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-10 shrink-0 items-end gap-1 bg-sidebar px-2">
          <div role="tablist" className="flex min-w-0 flex-1 items-end gap-0.5">
            <BrainTab name="그래프 보기" on={shown === 'graph'} onOpen={() => setShown('graph')} />
            {shown === 'gallery' ? (
              <BrainTab
                name="썸네일"
                on
                onOpen={() => undefined}
                onClose={() => setShown('graph')}
              />
            ) : null}
            {tabs.map((id) => (
              <BrainTab
                key={id}
                name={names.get(id) ?? '없어진 자료'}
                on={shown === id}
                onOpen={() => setShown(id)}
                onClose={() => closeTab(id)}
              />
            ))}
          </div>
          {current ? (
            <span className="pb-1">
              <RibbonButton
                label={sideOpen ? '이어진 자료 접기' : '이어진 자료 펼치기'}
                icon={PanelRight}
                onClick={() => setSideOpen(!sideOpen)}
              />
            </span>
          ) : null}
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="relative flex min-w-0 flex-1 flex-col">
            {/* The graph stays alive behind a note, so coming back finds it as it was. */}
            <div className={cn('absolute inset-0', shown !== 'graph' && 'invisible')}>
              <GraphCanvas
                data={graph}
                options={options}
                lit={lit}
                marked={tabs.at(-1) ?? null}
                onOpen={(node) => openNode(node.id)}
                viewRef={view}
                covered={96}
              />
              <GraphSettings
                filters={filters}
                options={options}
                onFilters={setFilters}
                onOptions={setOptions}
                view={view}
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center px-16">
                <div className="pointer-events-auto flex w-full max-w-xl flex-col gap-2.5">
                  {answer ? (
                    <BrainAnswerCard
                      answer={answer}
                      files={answer.ids.map((id) => ({
                        id,
                        name: names.get(id) ?? '',
                        folder: placeName(id)
                      }))}
                      onClose={close}
                      onOpen={openFile}
                      onUse={() => startWith(answer.ids)}
                    />
                  ) : null}
                  <div data-guide="brain-ask">
                    <GlowComposer
                      value={question}
                      onChange={setQuestion}
                      onSubmit={(text) => {
                        setQuestion('')
                        setFolder(null)
                        void ask(text)
                      }}
                      label="내 자료에 물어보기"
                      placeholder="내 자료에 무엇이든 물어보세요"
                    />
                  </div>
                </div>
              </div>
              <p
                role="status"
                className="absolute right-3 bottom-1.5 flex items-center gap-2 text-xs text-muted-foreground tabular-nums"
              >
                {progress ? <Loader2 className="size-3 animate-spin" /> : null}
                {progress
                  ? progress.done === 0
                    ? '내용을 읽고 주제를 정하는 중'
                    : `주제별로 묶는 중 ${progress.done}/${progress.total}`
                  : `점 ${graph.nodes.length}개, 연결 ${graph.links.length}개`}
              </p>
              {assets.length === 0 ? (
                <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted-foreground">
                  터미널에서 문서나 이미지를 만들면 이곳에 모입니다
                </p>
              ) : null}
            </div>
            {shown === 'gallery' ? <AssetGallery isShown={isKnowledge} /> : null}
            {current ? (
              <>
                <p className="shrink-0 truncate py-2 text-center text-xs text-muted-foreground">
                  {placeName(current.id)} /{' '}
                  <span className="text-foreground">{names.get(shown)}</span>
                </p>
                <div className="min-h-0 flex-1" data-board-card-body>
                  <BrainNoteBody
                    key={current.id}
                    asset={current}
                    editable={outRoot !== null && current.location.startsWith(`${outRoot}/`)}
                  />
                </div>
              </>
            ) : null}
          </div>
          {current && sideOpen ? (
            <BrainNoteSide
              asset={current}
              graph={graph}
              tree={tree}
              words={filed[current.id]?.words ?? []}
              now={now}
              onNode={openNode}
              onTag={(word) => openNode(`tag:${word}`)}
              onUse={() => startWith([current.id])}
            />
          ) : null}
        </div>
      </div>
      <BrainNoteDialog
        open={noteOpen}
        tree={tree}
        folderId={folder}
        onClose={() => setNoteOpen(false)}
        onSaved={(id) => {
          setNoteOpen(false)
          setTabs((before) => [...before, id])
          setShown(id)
        }}
      />
      <AssetLightbox />
    </div>
  )
}
