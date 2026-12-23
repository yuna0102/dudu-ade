import type { GraphNode } from './brain-graph'
import type { Body } from './graph-force'

export type Dot = Body & { node: GraphNode; radius: number; near: Set<string> }

const spot = (id: string): number => {
  let hash = 7
  for (let index = 0; index < id.length; index += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 16777619)
  }
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296
}

/** Dots for the nodes: known ones stay where they are, new ones start beside something they are tied to. */
export function placeDots(
  nodes: readonly GraphNode[],
  links: readonly (readonly [string, string])[],
  before: ReadonlyMap<string, Dot>
): { dots: Dot[]; byId: Map<string, Dot>; lines: [Dot, Dot][] } {
  const near = new Map(nodes.map((node) => [node.id, new Set<string>()]))
  for (const [a, b] of links) {
    near.get(a)?.add(b)
    near.get(b)?.add(a)
  }
  const byId = new Map<string, Dot>()
  const dots = nodes.map((node) => {
    const old = before.get(node.id)
    const known = [...(near.get(node.id) ?? [])].map((id) => before.get(id)).find(Boolean)
    const turn = spot(node.id) * 2 * Math.PI
    const out = known ? 60 : 200 + 900 * spot(`${node.id}r`)
    const dot: Dot = {
      node,
      near: near.get(node.id) ?? new Set(),
      radius: Math.max(6, Math.min(3 * Math.sqrt((near.get(node.id)?.size ?? 0) + 1), 26)),
      x: old?.x ?? (known?.x ?? 0) + Math.cos(turn) * out,
      y: old?.y ?? (known?.y ?? 0) + Math.sin(turn) * out,
      vx: 0,
      vy: 0,
      held: false
    }
    byId.set(node.id, dot)
    return dot
  })
  const lines = links.flatMap(([a, b]): [Dot, Dot][] => {
    const [one, other] = [byId.get(a), byId.get(b)]
    return one && other ? [[one, other]] : []
  })
  return { dots, byId, lines }
}
