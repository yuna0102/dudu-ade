import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import { validRelay, type BoardRelay, type RelayNode } from './relay'

export const store = useDuduAdeStore.getState

export const relayNow = (): BoardRelay | undefined => validRelay(store().board.relay)

export const setRelay = (patch: (relay: BoardRelay) => Partial<BoardRelay>): void =>
  store().updateBoard((board) => {
    const relay = validRelay(board.relay)
    return relay ? { relay: { ...relay, ...patch(relay) } } : {}
  })

export const patchNode = (id: string, patch: Partial<RelayNode>): void =>
  setRelay((relay) => ({ nodes: relay.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) }))

export const terminalOf = (
  node: RelayNode | undefined,
  terminals: readonly BoardTerminal[]
): BoardTerminal | undefined =>
  node?.cardKey ? terminals.find((t) => t.key === node.cardKey) : undefined
