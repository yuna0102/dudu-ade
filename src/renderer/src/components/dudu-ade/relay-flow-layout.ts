import type { AgentActivity, OutsideTool } from '../../../../shared/dudu-ade-code-board'
import type { BoardRelay, RelayNode } from './relay'
import { columnsOf } from './relay-process'

// Roomy nodes: role row, three detail lines and an output row inside the card, each with its own spacing.
export const NODE_W = 236
export const NODE_H = 160
export const SUB_W = 140
export const SUB_H = 30
const GAP_X = 76
const GAP_Y = 30
const SUB_GAP = 8
/** Output icons now sit inside the node, so nothing hangs below it. */
const OUT_ROOM = 0
export const PAD = 18

/** A sub-agent counts as working while it touched something within this window; then its node goes away. */
export const SUB_ACTIVE_MS = 90_000

export type FlowNode = {
  id: string
  x: number
  y: number
  node?: RelayNode
  tool?: OutsideTool
  title: string
  sub: string
  /** Tool node: used within the last minute, so the lines into it carry a moving dot. */
  live?: boolean
}

/** An outside tool shown at the end of the flow, linked from the nodes whose windows used it. */
export type ToolInput = {
  tool: OutsideTool
  title: string
  sub: string
  live: boolean
  from: string[]
}

export type SubNode = { id: string; parent: string; x: number; y: number; activity: AgentActivity }

export const DEFAULT_ICON = { conductor: 'crown', node: 'bot' } as const

/** Sub-agents of a window that are still at work, newest first. */
export function liveSubagents(
  activity: readonly AgentActivity[],
  paneKey: string | undefined,
  now: number
): AgentActivity[] {
  return paneKey
    ? activity
        .filter(
          (entry) =>
            entry.paneKey === paneKey && entry.subagent && now - entry.lastAt < SUB_ACTIVE_MS
        )
        .toSorted((a, b) => b.lastAt - a.lastAt)
    : []
}

/**
 * Columns by distance from the head, then the tool column. A node with live sub-agents takes the room they need
 * below it. Positions the user dragged win.
 */
export function relayFlowNodes(
  relay: BoardRelay,
  edges: readonly [string, string][],
  subsOf: (node: RelayNode) => AgentActivity[] = () => [],
  tools: ToolInput[] = []
): { nodes: FlowNode[]; subs: SubNode[]; edges: [string, string][] } {
  const columns: FlowNode[][] = columnsOf(relay, edges).map((column) =>
    column.map((node) => ({ id: node.id, x: 0, y: 0, node, title: node.role, sub: '' }))
  )
  if (tools.length > 0) {
    columns.push(
      tools.map((t) => ({
        id: `tool:${t.tool}`,
        x: 0,
        y: 0,
        tool: t.tool,
        title: t.title,
        sub: t.sub,
        live: t.live
      }))
    )
  }
  const subCount = (n: FlowNode): number => (n.node ? subsOf(n.node).length : 0)
  const heightOf = (n: FlowNode): number =>
    NODE_H + OUT_ROOM + (subCount(n) > 0 ? SUB_GAP + subCount(n) * (SUB_H + SUB_GAP) : 0)
  const columnHeight = (column: FlowNode[]): number =>
    column.reduce((sum, n) => sum + heightOf(n), 0) + (column.length - 1) * GAP_Y
  const tallest = Math.max(0, ...columns.map(columnHeight))
  const nodes: FlowNode[] = []
  const subs: SubNode[] = []
  for (const [index, column] of columns.entries()) {
    let y = PAD + (tallest - columnHeight(column)) / 2
    for (const n of column) {
      const moved = relay.layout?.[n.id]
      const placed = { ...n, x: moved?.x ?? PAD + index * (NODE_W + GAP_X), y: moved?.y ?? y }
      nodes.push(placed)
      for (const [row, activity] of (n.node ? subsOf(n.node) : []).entries()) {
        subs.push({
          id: `sub:${activity.paneKey}:${activity.subagent?.id}`,
          parent: n.id,
          x: placed.x + (NODE_W - SUB_W) / 2 + 10,
          y: placed.y + NODE_H + OUT_ROOM + SUB_GAP + row * (SUB_H + SUB_GAP),
          activity
        })
      }
      y += heightOf(n) + GAP_Y
    }
  }
  const ids = new Set(nodes.map((n) => n.id))
  const toolEdges = tools.flatMap((t) =>
    t.from.filter((id) => ids.has(id)).map((id): [string, string] => [id, `tool:${t.tool}`])
  )
  return {
    nodes,
    subs,
    edges: [...edges.filter(([a, b]) => ids.has(a) && ids.has(b)), ...toolEdges]
  }
}
