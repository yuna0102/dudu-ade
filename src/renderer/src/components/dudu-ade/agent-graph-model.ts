import type { AgentActivity } from '../../../../shared/dudu-ade-code-board'
import type { BoardAgentBucket } from './board-agent-labels'

export const NODE_W = 210
export const NODE_H = 92
export const SUB_W = 180
export const SUB_H = 58
const CELL_W = NODE_W + 50
const CELL_H = NODE_H + 90
/** A sub-agent is shown while it changed something this recently. */
export const SUB_SHOWN_MS = 30 * 60 * 1000

export type GraphWindow = {
  key: string
  paneKey: string
  label: string
  model: string | null
  bucket: BoardAgentBucket
  /** Where the window's card sits on the board; the graph keeps that arrangement. */
  at: { x: number; y: number }
}

export type GraphNode = {
  id: string
  key: string
  label: string
  model: string | null
  bucket: BoardAgentBucket
  sub: { id: string; description: string } | null
  activity: AgentActivity[]
  x: number
  y: number
  w: number
  h: number
}

export type GraphEdge = {
  from: string
  to: string
  label?: string
  kind: 'link' | 'spawn'
  live: boolean
}

/**
 * Windows become nodes in the board's own arrangement (snapped to a grid so none overlap), each busy sub-agent a
 * small node under its window. Lines are the board's links, lit while a message just went that way, and
 * window-to-sub-agent spawns.
 */
export function buildAgentGraph(args: {
  windows: readonly GraphWindow[]
  links: readonly { from: string; to: string; label?: string; rule?: string }[]
  liveFlows: readonly { from: string; to: string }[]
  activity: readonly AgentActivity[]
  now: number
}): { nodes: GraphNode[]; edges: GraphEdge[]; width: number; height: number } {
  const { windows, links, liveFlows, activity, now } = args
  const minX = windows.length > 0 ? Math.min(...windows.map((w) => w.at.x)) : 0
  const minY = windows.length > 0 ? Math.min(...windows.map((w) => w.at.y)) : 0
  // Board cards are about three times a node; this keeps the arrangement but tightens the distances.
  const taken = new Set<string>()
  const ordered = [...windows].sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x)
  const nodes: GraphNode[] = []
  const edges: GraphEdge[] = []
  for (const window of ordered) {
    let col = Math.round((window.at.x - minX) / 700)
    const row = Math.round((window.at.y - minY) / 460) * 2
    while (taken.has(`${col}:${row}`)) {
      col += 1
    }
    taken.add(`${col}:${row}`)
    const mine = activity.filter((entry) => entry.paneKey === window.paneKey)
    const node: GraphNode = {
      id: window.key,
      key: window.key,
      label: window.label,
      model: window.model,
      bucket: window.bucket,
      sub: null,
      activity: mine.filter((entry) => !entry.subagent),
      x: 24 + col * CELL_W,
      y: 24 + row * CELL_H,
      w: NODE_W,
      h: NODE_H
    }
    nodes.push(node)
    const subs = new Map<string, AgentActivity[]>()
    for (const entry of mine) {
      if (entry.subagent && now - entry.lastAt < SUB_SHOWN_MS) {
        subs.set(entry.subagent.id, [...(subs.get(entry.subagent.id) ?? []), entry])
      }
    }
    let subCol = col
    for (const [id, entries] of subs) {
      while (taken.has(`${subCol}:${row + 1}`)) {
        subCol += 1
      }
      taken.add(`${subCol}:${row + 1}`)
      nodes.push({
        id: `${window.key}#${id}`,
        key: window.key,
        label: entries[0].subagent!.description,
        model: window.model,
        bucket:
          now - Math.max(...entries.map((e) => e.lastAt)) < 2 * 60 * 1000 ? 'working' : 'waiting',
        sub: entries[0].subagent,
        activity: entries,
        x: 24 + subCol * CELL_W + 15,
        y: 24 + (row + 1) * CELL_H - 50,
        w: SUB_W,
        h: SUB_H
      })
      edges.push({ from: window.key, to: `${window.key}#${id}`, kind: 'spawn', live: false })
    }
  }
  const ids = new Set(nodes.map((node) => node.id))
  const lit = new Set(liveFlows.map((flow) => `${flow.from}>${flow.to}`))
  for (const link of links) {
    if (ids.has(link.from) && ids.has(link.to)) {
      edges.push({
        from: link.from,
        to: link.to,
        label: link.label ?? link.rule?.slice(0, 24),
        kind: 'link',
        live: lit.has(`${link.from}>${link.to}`) || lit.has(`${link.to}>${link.from}`)
      })
    }
  }
  // A message between two windows with no link still shows while it travels.
  for (const flow of liveFlows) {
    if (
      ids.has(flow.from) &&
      ids.has(flow.to) &&
      !edges.some(
        (e) =>
          (e.from === flow.from && e.to === flow.to) || (e.from === flow.to && e.to === flow.from)
      )
    ) {
      edges.push({ from: flow.from, to: flow.to, kind: 'link', live: true })
    }
  }
  const width = Math.max(...nodes.map((n) => n.x + n.w), 0) + 24
  const height = Math.max(...nodes.map((n) => n.y + n.h), 0) + 24
  return { nodes, edges, width, height }
}
