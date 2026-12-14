import type { AgentActivity, AgentToolUse } from '../../../../shared/dudu-ade-code-board'
import { memberLabel, memberOf, type BoardRelay } from './relay'

export const NODE_W = 156
export const NODE_H = 60
export const SUB_W = 136
export const SUB_H = 32
const GAP_X = 64
const GAP_Y = 22
const SUB_GAP = 8
export const PAD = 16

/** A sub-agent counts as working while it touched something within this window; then its node goes away. */
export const SUB_ACTIVE_MS = 90_000

export type FlowNode = {
  id: string
  kind: 'goal' | 'conductor' | 'step' | 'proposal' | 'done' | 'tool'
  x: number
  y: number
  title: string
  sub: string
  agent?: string
  icon: string
  state?: 'running' | 'seen' | 'done' | 'waiting'
  tabId?: string
  tool?: AgentToolUse['tool']
  /** Tool node: used within the last minute, so the lines into it carry a moving dot. */
  live?: boolean
}

/** An outside tool shown at the end of the flow, linked from the nodes whose windows used it. */
export type ToolInput = {
  tool: AgentToolUse['tool']
  title: string
  sub: string
  live: boolean
  from: string[]
}

export type SubNode = {
  id: string
  parent: string
  x: number
  y: number
  activity: AgentActivity
}

export const DEFAULT_ICON: Record<FlowNode['kind'], string> = {
  goal: 'flag',
  conductor: 'crown',
  step: 'bot',
  proposal: 'bot',
  done: 'check',
  tool: 'bot'
}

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
 * Columns: goal, conductor, one per batch, then proposals and the end. A node with live sub-agents takes the room
 * they need below it. Dragged positions and the user's link edits are applied on top.
 */
export function relayFlowNodes(
  relay: BoardRelay,
  subsOf: (node: FlowNode) => AgentActivity[] = () => [],
  tools: ToolInput[] = []
): { nodes: FlowNode[]; subs: SubNode[]; edges: [string, string][] } {
  const base = (
    kind: FlowNode['kind'],
    rest: Omit<FlowNode, 'kind' | 'x' | 'y' | 'icon'>
  ): FlowNode => ({
    kind,
    x: 0,
    y: 0,
    icon: relay.icons?.[rest.id] ?? DEFAULT_ICON[kind],
    ...rest
  })
  const columns: FlowNode[][] = [
    [base('goal', { id: 'goal', title: '목표', sub: relay.goal })],
    [
      base('conductor', {
        id: 'conductor',
        title: '지휘',
        sub: memberLabel(relay.conductor),
        agent: memberOf(relay.conductor).agent,
        tabId: relay.conductorTab
      })
    ]
  ]
  for (const batch of new Set(relay.steps.map((step) => step.batch))) {
    columns.push(
      relay.steps
        .filter((step) => step.batch === batch)
        .map((step) =>
          base('step', {
            id: step.id,
            title: step.role,
            sub: memberLabel(step.member),
            agent: memberOf(step.member).agent,
            state: step.state,
            tabId: step.tabId
          })
        )
    )
  }
  if (relay.proposal) {
    columns.push(
      relay.proposal.map((ask, index) =>
        base('proposal', {
          id: ask.id ?? `p${index}`,
          title: ask.role,
          sub: `${memberLabel(ask.member)} (확인 대기)`,
          agent: memberOf(ask.member).agent,
          state: 'waiting'
        })
      )
    )
  }
  if (relay.done) {
    columns.push([base('done', { id: 'done', title: '완료', sub: relay.done })])
  }
  const flowColumns = columns.length
  if (tools.length > 0) {
    columns.push(
      tools.map((t) => ({
        ...base('tool', { id: `tool:${t.tool}`, title: t.title, sub: t.sub }),
        tool: t.tool,
        live: t.live
      }))
    )
  }
  const heightOf = (node: FlowNode): number => {
    const count = subsOf(node).length
    return NODE_H + (count > 0 ? SUB_GAP + count * (SUB_H + SUB_GAP) : 0)
  }
  const columnHeight = (column: FlowNode[]): number =>
    column.reduce((sum, node) => sum + heightOf(node), 0) + (column.length - 1) * GAP_Y
  const tallest = Math.max(...columns.map(columnHeight))
  const nodes: FlowNode[] = []
  const subs: SubNode[] = []
  for (const [index, column] of columns.entries()) {
    let y = PAD + (tallest - columnHeight(column)) / 2
    for (const node of column) {
      const moved = relay.layout?.[node.id]
      const placed = { ...node, x: moved?.x ?? PAD + index * (NODE_W + GAP_X), y: moved?.y ?? y }
      nodes.push(placed)
      for (const [row, activity] of subsOf(node).entries()) {
        subs.push({
          id: `sub:${activity.paneKey}:${activity.subagent?.id}`,
          parent: node.id,
          x: placed.x + (NODE_W - SUB_W) / 2 + 10,
          y: placed.y + NODE_H + SUB_GAP + row * (SUB_H + SUB_GAP),
          activity
        })
      }
      y += heightOf(node) + GAP_Y
    }
  }
  const ids = new Set(nodes.map((node) => node.id))
  const hidden = relay.links?.hide ?? []
  const drawn = columns
    .slice(1, flowColumns)
    .flatMap((column, at) =>
      columns[at].flatMap((from) => column.map((to): [string, string] => [from.id, to.id]))
    )
    .filter(([a, b]) => !hidden.some(([x, y]) => x === a && y === b))
  const added = (relay.links?.add ?? []).filter(
    ([a, b]) => ids.has(a) && ids.has(b) && !drawn.some(([x, y]) => x === a && y === b)
  )
  const toolEdges = tools.flatMap((t) =>
    t.from.filter((id) => ids.has(id)).map((id): [string, string] => [id, `tool:${t.tool}`])
  )
  return {
    nodes,
    subs,
    edges: [
      ...drawn,
      ...added,
      ...toolEdges.filter(([a, b]) => !hidden.some(([x, y]) => x === a && y === b))
    ]
  }
}
