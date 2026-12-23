import {
  topId,
  topicId,
  type BrainFiling,
  type BrainTopic
} from '../../../../shared/dudu-ade-brain-topics'
import type { CollectedAsset } from './dudu-ade-store-types'

/** What the files are about, read from their content. */
export type BrainSorting = { topics: BrainTopic[]; filed: Record<string, BrainFiling> }

export type BrainFolder = { id: string; name: string; parentId: string | null; color: string }

/** What the user changed about the folders; everything else follows from where the files are. */
export type BrainEdits = {
  custom: { id: string; name: string; parentId: string | null }[]
  names: Record<string, string>
  removed: string[]
  /** Asset id to folder id. */
  placed: Record<string, string>
}

export const NO_BRAIN_EDITS: BrainEdits = { custom: [], names: {}, removed: [], placed: {} }

export type BrainTree = {
  folders: BrainFolder[]
  folderOf: Map<string, string>
  /** Files per folder, a parent counting its sub-folders too. */
  counts: Map<string, number>
  /** Other topics a file also touches. */
  also: Map<string, string[]>
}

const PALETTE = [
  '#ffc677',
  '#8db8ff',
  '#7fe3bb',
  '#ffb4b4',
  '#c9b6ff',
  '#8fe1f5',
  '#ffb08a',
  '#dfe9ff'
]
export const LOOSE_FOLDER = 'loose'
const REST = '그 밖의 작업'
const MAX_SUBS = 8
const MAX_TOPS = 9

const readable = (folder: string): string =>
  folder
    .replace(/^\d{4}-/, '')
    .replace(/[-_]+/g, ' ')
    .trim() || folder

/** Project and piece of work a file belongs to, read from its path. */
export function autoFolder(asset: Pick<CollectedAsset, 'kind' | 'location' | 'source'>): {
  top: string
  sub: string
} {
  if (asset.kind === 'artifact-link') {
    const window = asset.source.terminalTitle?.replace(/^[^\p{L}\p{N}]+/u, '').trim()
    return { top: '아티팩트', sub: window || '이름 없는 창' }
  }
  const parts = asset.location.split('/').filter(Boolean)
  const out = parts.indexOf('_out')
  if (out !== -1 && parts.length > out + 2) {
    const rest = parts.slice(out + 1, -1).filter((part) => part !== '지난작업')
    return { top: readable(rest[0]), sub: rest[1] ? readable(rest[1]) : '문서' }
  }
  if (parts.includes('tmp')) {
    return { top: '임시 파일', sub: '임시 파일' }
  }
  const projects = parts.indexOf('projects')
  const repo = parts[projects === -1 ? Math.max(0, parts.length - 2) : projects + 1]
  return { top: '코드와 문서', sub: readable(repo ?? '문서') }
}

/** Topics and each file's place: from what the files say, or from their paths until they are read; the user's edits go on top. */
export function buildBrainTree(
  assets: readonly CollectedAsset[],
  edits: BrainEdits,
  sorting: BrainSorting | null = null,
  looseName = '분류 안 함'
): BrainTree {
  const auto = new Map(sorting ? [] : assets.map((asset) => [asset.id, autoFolder(asset)] as const))
  const tops = new Map<string, Map<string, number>>()
  for (const { top, sub } of auto.values()) {
    const subs = tops.get(top) ?? new Map<string, number>()
    subs.set(sub, (subs.get(sub) ?? 0) + 1)
    tops.set(top, subs)
  }
  const sizeOf = (subs: Map<string, number>): number =>
    [...subs.values()].reduce((a, b) => a + b, 0)
  const ranked = [...tops].sort((a, b) => sizeOf(b[1]) - sizeOf(a[1]))
  const shownTops = new Set(ranked.slice(0, MAX_TOPS).map(([name]) => name))
  const folders: BrainFolder[] = []
  const removed = new Set(edits.removed)
  const add = (id: string, name: string, parentId: string | null): void => {
    if (!removed.has(id) && !folders.some((folder) => folder.id === id)) {
      const parent = folders.find((folder) => folder.id === parentId)
      const color =
        parent?.color ?? PALETTE[folders.filter((f) => !f.parentId).length % PALETTE.length]
      folders.push({ id, name: edits.names[id] ?? name, parentId, color })
    }
  }
  const namedSubs = new Map<string, Set<string>>()
  for (const [top, subs] of ranked) {
    if (!shownTops.has(top)) {
      continue
    }
    add(`auto:${top}`, top, null)
    const bySize = [...subs].sort((a, b) => b[1] - a[1])
    const keep = bySize.length > MAX_SUBS ? bySize.slice(0, MAX_SUBS - 1) : bySize
    namedSubs.set(top, new Set(keep.map(([sub]) => sub)))
    if (bySize.length > 1) {
      for (const [sub] of keep) {
        add(`auto:${top}/${sub}`, sub, `auto:${top}`)
      }
      if (bySize.length > keep.length) {
        add(`auto:${top}/${REST}`, REST, `auto:${top}`)
      }
    }
  }
  if (sorting) {
    const sizes = new Map<string, number>()
    for (const asset of assets) {
      const topic = sorting.filed[asset.id]?.topic ?? ''
      const top = topic.slice(0, topic.indexOf('/'))
      sizes.set(topic, (sizes.get(topic) ?? 0) + 1)
      sizes.set(top, (sizes.get(top) ?? 0) + 1)
    }
    const kept = new Set(Object.values(edits.placed))
    const bySize = (a: string, b: string): number => (sizes.get(b) ?? 0) - (sizes.get(a) ?? 0)
    const used = sorting.topics
      .filter((topic) => sizes.has(topicId(topic)) || kept.has(topicId(topic)))
      .sort((a, b) => bySize(topId(a.top), topId(b.top)) || bySize(topicId(a), topicId(b)))
    for (const topic of used) {
      add(topId(topic.top), topic.top, null)
      add(topicId(topic), topic.name, topId(topic.top))
    }
  }
  for (const folder of edits.custom) {
    add(folder.id, folder.name, folder.parentId)
  }
  const ids = new Set(folders.map((folder) => folder.id))
  // A removed parent takes its sub-folders with it.
  const alive = folders.filter((folder) => !folder.parentId || ids.has(folder.parentId))
  const aliveIds = new Set(alive.map((folder) => folder.id))
  const folderOf = new Map<string, string>()
  const counts = new Map<string, number>()
  const parentOf = new Map(alive.map((folder) => [folder.id, folder.parentId]))
  const also = new Map<string, string[]>()
  const homesOf = (asset: CollectedAsset): string[] => {
    const read = sorting?.filed[asset.id]
    if (read) {
      also.set(
        asset.id,
        read.also.filter((id) => aliveIds.has(id))
      )
      return [read.topic, read.topic.slice(0, read.topic.indexOf('/'))]
    }
    const path = auto.get(asset.id)
    return path
      ? [
          `auto:${path.top}/${namedSubs.get(path.top)?.has(path.sub) ? path.sub : REST}`,
          `auto:${path.top}`
        ]
      : []
  }
  for (const asset of assets) {
    const place =
      [edits.placed[asset.id], ...homesOf(asset)].find(
        (id) => id !== undefined && aliveIds.has(id)
      ) ?? LOOSE_FOLDER
    folderOf.set(asset.id, place)
    counts.set(place, (counts.get(place) ?? 0) + 1)
    const parent = parentOf.get(place)
    if (parent) {
      counts.set(parent, (counts.get(parent) ?? 0) + 1)
    }
  }
  if (counts.has(LOOSE_FOLDER)) {
    alive.push({ id: LOOSE_FOLDER, name: looseName, parentId: null, color: '#8fa3cb' })
  }
  return { folders: alive, folderOf, counts, also }
}

const ENDINGS =
  /(이었지|였지|이랑|에서|으로|에게|한테|까지|부터|이|가|은|는|을|를|의|에|로|과|와|도)$/
const COMMON =
  /^(어디|있지|있어|찾아|보여|알려|모아|관련|자료|문서|파일|최근|뭐|무엇|어떤|그거|이거|해줘|만든|만들었|왜|언제|줘|좀)$/

export const searchWords = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((word) => (word.length > 2 ? word.replace(ENDINGS, '') : word))
    .filter((word) => word.length > 1 && !COMMON.test(word))

/** Best matches first; newer files win ties. */
export function searchBrain<T extends { id: string; text: string; at: number }>(
  query: string,
  files: readonly T[],
  limit: number
): T[] {
  const words = searchWords(query)
  if (words.length === 0) {
    return []
  }
  return files
    .map((file) => {
      const text = file.text.toLowerCase()
      return { file, score: words.reduce((sum, w) => sum + (text.includes(w) ? w.length : 0), 0) }
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.file.at - a.file.at)
    .slice(0, limit)
    .map(({ file }) => file)
}
