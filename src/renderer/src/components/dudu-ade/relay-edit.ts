import { toast } from 'sonner'
import { newBoardId } from './board-layout-state'
import { useDuduAdeStore } from './dudu-ade-store'
import type { BoardRelay, RelayAsk, RelayNode } from './relay'
import { ensureLinks, patchNode, setRelay } from './relay-actions'

type Tool = NonNullable<BoardRelay['pinnedTools']>[number]

/** Ready-made nodes the add control offers besides an empty one. */
export const NODE_PRESETS = {
  empty: { role: '새 노드', member: 'opus', scope: undefined },
  verifier: {
    role: '검증자',
    member: 'gemini',
    scope: '맥락 없이 결과만 읽고 빠진 위험, 테스트 구멍, 반대 근거만 돌려줌. 직접 고치지 않음'
  },
  observer: {
    role: '관찰',
    member: 'sonnet',
    scope:
      '다른 노드 기록과 AGENTS.md 를 읽고, 지켜지지 않거나 쌓이기만 하는 규칙을 지우기 또는 고치기로 제안. 직접 고치지 않음'
  }
} as const

/** A new node without a terminal yet; the user picks one or opens a new one from its popover. */
export function addNode(preset: keyof typeof NODE_PRESETS = 'empty'): string {
  const id = `n${newBoardId()
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 6)}`
  const { role, member, scope } = NODE_PRESETS[preset]
  setRelay((r) => ({ nodes: [...r.nodes, { id, role, member, scope }] }))
  return id
}

export const editNode = (
  id: string,
  patch: Partial<Pick<RelayNode, 'role' | 'scope' | 'member'>>
): void => patchNode(id, patch)

/** Binds a node to a board terminal; a terminal is one node only, so another node holding it lets go. */
export function bindNode(id: string, cardKey: string | undefined): void {
  setRelay((r) => ({
    nodes: r.nodes.map((n) =>
      n.id === id
        ? { ...n, cardKey, pendingTab: undefined, state: undefined }
        : cardKey && n.cardKey === cardKey
          ? { ...n, cardKey: undefined, state: undefined }
          : n
    )
  }))
  ensureLinks()
}

/** Offers to put the relay and the board links back the way they were before a removal. */
function undoable(message: string, change: () => void): void {
  const before = useDuduAdeStore.getState().board
  const shape = before.relay?.nodes ? before.relay : undefined
  const { nodes, edges, proposal } = shape ?? {}
  const linkIds = new Set(useDuduAdeStore.getState().board.links.map((l) => l.id))
  change()
  const removedLinks = before.links.filter(
    (l) =>
      !useDuduAdeStore.getState().board.links.some((now) => now.id === l.id) && linkIds.has(l.id)
  )
  toast(message, {
    action: {
      label: '되돌리기',
      onClick: () => {
        // Only the process's shape comes back, on the same board; progress made since (states, next.json) stays.
        if (!nodes || useDuduAdeStore.getState().board.id !== before.id) {
          return
        }
        setRelay((r) => ({
          nodes: nodes.map((n) => r.nodes.find((x) => x.id === n.id) ?? n),
          edges,
          proposal: r.proposal ?? proposal
        }))
        if (removedLinks.length > 0) {
          useDuduAdeStore
            .getState()
            .updateBoard((board) => ({ links: [...board.links, ...removedLinks] }))
        }
      }
    }
  })
}

/** Takes a node out of the process; its terminal stays on the board. */
export const removeNode = (id: string): void =>
  undoable('노드를 뺐습니다', () =>
    setRelay((r) => ({
      nodes: r.nodes.filter((n) => n.id !== id),
      edges: r.edges.filter(([a, b]) => a !== id && b !== id),
      proposal: r.proposal?.some((ask) => ask.node !== id)
        ? r.proposal.filter((ask) => ask.node !== id)
        : undefined
    }))
  )

/** A new line gets its relation at once, carried by a board link between the two terminals. */
export function addEdge(from: string, to: string): void {
  setRelay((r) =>
    r.edges.some(([a, b]) => a === from && b === to) ? {} : { edges: [...r.edges, [from, to]] }
  )
  ensureLinks()
}

/** Removing a line removes its board link too, so the board and the flow keep showing the same thing. */
export function removeEdge(from: string, to: string): void {
  undoable('연결선을 지웠습니다', () => dropEdge(from, to))
}

function dropEdge(from: string, to: string): void {
  const store = useDuduAdeStore.getState()
  const relay = store.board.relay
  const nodes = relay?.nodes ?? []
  const fromKey = nodes.find((n) => n.id === from)?.cardKey
  const toKey = nodes.find((n) => n.id === to)?.cardKey
  setRelay((r) => ({ edges: r.edges.filter(([a, b]) => !(a === from && b === to)) }))
  if (fromKey && toKey) {
    store.updateBoard((board) => ({
      links: board.links.filter((l) => !(l.from === fromKey && l.to === toKey))
    }))
  }
}

export const editProposal = (id: string, ask: string): void =>
  setRelay((r) => ({ proposal: r.proposal?.map((p) => (p.id === id ? { ...p, ask } : p)) }))

export const dropProposal = (asks: readonly RelayAsk[]): void =>
  setRelay((r) => ({
    proposal: undefined,
    nodes: r.nodes.map((n) =>
      n.state === 'waiting' && asks.some((a) => a.node === n.id) ? { ...n, state: undefined } : n
    )
  }))

export const setNodeIcon = (nodeId: string, icon: string): void =>
  setRelay((r) => ({ icons: { ...r.icons, [nodeId]: icon } }))

export const moveNode = (nodeId: string, at: { x: number; y: number }): void =>
  setRelay((r) => ({ layout: { ...r.layout, [nodeId]: at } }))

export const resetFlowLayout = (): void => setRelay(() => ({ layout: undefined }))

export const pinTool = (tool: Tool): void =>
  setRelay((r) => ({ pinnedTools: [...new Set([...(r.pinnedTools ?? []), tool])] }))

export const unpinTool = (tool: Tool): void =>
  setRelay((r) => ({ pinnedTools: (r.pinnedTools ?? []).filter((t) => t !== tool) }))

/** Which node a tool node hangs from, set by dragging a node's dot onto it. */
export const setToolFrom = (tool: Tool, nodeId: string | undefined): void =>
  setRelay((r) => ({ toolFrom: { ...r.toolFrom, [tool]: nodeId } }))
