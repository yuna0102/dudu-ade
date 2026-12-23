import type { BrainTree } from './brain-folders'
import type { Filed } from './brain-links'
import type { CollectedAsset } from './dudu-ade-store-types'

export type GraphNode = {
  id: string
  name: string
  kind: 'file' | 'topic' | 'tag'
  /** Colour of its group; null draws it grey. */
  color: string | null
}
export type GraphData = { nodes: GraphNode[]; links: [string, string][] }
export type GraphFilters = {
  search: string
  tags: boolean
  attachments: boolean
  orphans: boolean
  topics: boolean
  colors: boolean
}

const ATTACHMENT = new Set<CollectedAsset['kind']>(['image', 'video', 'pdf'])
const LINKS_EACH = 2

/** Files, the topics they belong to and, when asked, their tags, tied by what they say. */
export function buildGraph(
  assets: readonly CollectedAsset[],
  names: ReadonlyMap<string, string>,
  tree: BrainTree,
  filed: Filed,
  related: (id: string, limit: number) => string[],
  filters: GraphFilters
): GraphData {
  const wanted = filters.search.trim().toLowerCase()
  const colorOf = new Map(tree.folders.map((folder) => [folder.id, folder.color]))
  const nodes = new Map<string, GraphNode>()
  const links = new Map<string, [string, string]>()
  const link = (a: string, b: string): void => {
    if (a !== b && nodes.has(a) && nodes.has(b)) {
      const pair: [string, string] = a < b ? [a, b] : [b, a]
      links.set(pair.join('\n'), pair)
    }
  }
  const shown = assets.filter((asset) => {
    if (!filters.attachments && ATTACHMENT.has(asset.kind)) {
      return false
    }
    const words = filed[asset.id]?.words ?? []
    return (
      !wanted ||
      [
        names.get(asset.id) ?? '',
        asset.location,
        ...words,
        ...words.map((word) => `#${word}`)
      ].some((text) => text.toLowerCase().includes(wanted))
    )
  })
  for (const { id } of shown) {
    const place = tree.folderOf.get(id) ?? ''
    nodes.set(id, {
      id,
      name: names.get(id) ?? id,
      kind: 'file',
      color: filters.colors ? (colorOf.get(place) ?? null) : null
    })
  }
  if (filters.topics) {
    const used = new Set(shown.map(({ id }) => tree.folderOf.get(id)))
    const parents = new Set(tree.folders.filter((f) => used.has(f.id)).map((f) => f.parentId))
    for (const { id, name, color } of tree.folders) {
      // "Unsorted" says nothing about its files, so it ties nothing together.
      if (id !== 'loose' && (used.has(id) || parents.has(id))) {
        nodes.set(id, { id, name, kind: 'topic', color: filters.colors ? color : null })
      }
    }
    for (const { id, parentId } of tree.folders) {
      if (parentId) {
        link(id, parentId)
      }
    }
  }
  for (const { id } of shown) {
    link(id, tree.folderOf.get(id) ?? '')
    tree.also.get(id)?.forEach((topic) => link(id, topic))
    related(id, LINKS_EACH).forEach((other) => link(id, other))
  }
  if (filters.tags) {
    const holders = new Map<string, string[]>()
    for (const { id } of shown) {
      for (const word of new Set(filed[id]?.words)) {
        holders.set(word, [...(holders.get(word) ?? []), id])
      }
    }
    for (const [word, ids] of holders) {
      if (ids.length > 1) {
        const id = `tag:${word}`
        nodes.set(id, { id, name: `#${word}`, kind: 'tag', color: null })
        ids.forEach((file) => link(file, id))
      }
    }
  }
  if (!filters.orphans) {
    const tied = new Set([...links.values()].flat())
    for (const id of nodes.keys()) {
      if (!tied.has(id)) {
        nodes.delete(id)
      }
    }
  }
  return { nodes: [...nodes.values()], links: [...links.values()] }
}

/** One dot and everything tied to it. */
export function graphAround(graph: GraphData, id: string): GraphData {
  const links = graph.links.filter(([a, b]) => a === id || b === id)
  const near = new Set([id, ...links.flat()])
  return {
    nodes: graph.nodes.filter((node) => near.has(node.id)),
    links: graph.links.filter(([a, b]) => near.has(a) && near.has(b))
  }
}
