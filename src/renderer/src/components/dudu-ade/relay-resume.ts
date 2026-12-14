import type { TerminalTabActivityStatus } from '@/components/tab-bar/terminal-tab-activity-status'
import { toast } from 'sonner'
import { sendToCard } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'
import { workerPrompt, type BoardRelay, type RelayNode } from './relay'
import { relayRelations } from './relay-process'
import { patchNode, relayNow, store, terminalOf } from './relay-store'

const WORKING: ReadonlySet<TerminalTabActivityStatus | undefined> = new Set([
  'working',
  'permission',
  'monitoring'
])

/**
 * Nodes that should be working but whose window is not: after the app restarts, or when a window lost its prompt.
 * Nodes waiting for a result file or for a usage limit are not stuck.
 */
export function stuckNodes(
  relay: BoardRelay,
  statusOf: (cardKey: string) => TerminalTabActivityStatus | undefined,
  now = Date.now()
): RelayNode[] {
  return relay.nodes.filter(
    (n) =>
      n.state === 'running' &&
      now - (n.sentAt ?? 0) > 60_000 &&
      !n.awaitingFile &&
      !n.limited &&
      !!n.cardKey &&
      !WORKING.has(statusOf(n.cardKey))
  )
}

/** Sends the same ask again to each stuck node's terminal; finished nodes are left alone. */
export async function resendNodes(
  nodes: readonly RelayNode[],
  terminals: readonly BoardTerminal[]
): Promise<void> {
  const relay = relayNow()
  if (!relay) {
    return
  }
  const relations = relayRelations(relay, store().board.links)
  let sent = 0
  for (const picked of nodes) {
    // The list was taken at render time; a node that finished since is left alone.
    const node = relayNow()?.nodes.find((n) => n.id === picked.id)
    if (node?.state !== 'running') {
      continue
    }
    const terminal = terminalOf(node, terminals)
    const ok =
      !!terminal &&
      (await sendToCard(terminal, `[릴레이 재개]\n${workerPrompt(relay, node, relations)}`).catch(
        () => false
      ))
    if (ok) {
      sent += 1
      patchNode(node.id, { state: 'running', sentAt: Date.now() })
    }
  }
  toast(
    sent === nodes.length
      ? `멈춘 노드 ${sent}개에 다시 보냈습니다`
      : `${nodes.length}개 중 ${sent}개만 보냈습니다. 터미널이 열려 있는지 확인해 주세요`
  )
}
