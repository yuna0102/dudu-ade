import { toast } from 'sonner'
import { paneKeyOf } from './board-agent-labels'
import { newBoardId, type BoardLink } from './board-layout-state'
import { linkFingerprint, sendToCard } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'
import { cardDisplayTitle } from './BoardTerminalCard'
import {
  goalPrompt,
  headOf,
  memberLabel,
  processPrompt,
  type BoardRelay,
  type RelayNode
} from './relay'
import { autoRelation, linkOf, relayEdges, relayRelations } from './relay-process'
import { relayNow, setRelay, store, terminalOf } from './relay-store'

/** A node's window as the head reads it: its name, AI provider and model. */
function windowOf(node: RelayNode, terminals: readonly BoardTerminal[]): string {
  const terminal = terminalOf(node, terminals)
  if (!terminal) {
    return `터미널 없음(새로 열면 ${memberLabel(node.member)})`
  }
  const info = store().terminalModels[paneKeyOf(terminal)]
  const model = info?.model
  const agentTag =
    info?.agent === 'antigravity'
      ? 'Antigravity'
      : info?.agent === 'codex'
        ? 'Codex'
        : info?.agent === 'grok'
          ? 'Grok'
          : ''
  const detail = [
    agentTag && model?.toLowerCase() !== agentTag.toLowerCase() ? agentTag : '',
    model ?? ''
  ]
    .filter(Boolean)
    .join(' ')
  return `${cardDisplayTitle(terminal, store().board.names)} 터미널${detail ? `, ${detail}` : ''}`
}

/** Every line between two terminals gets a board link carrying its relation, filled in automatically. */
export function ensureLinks(): void {
  const relay = relayNow()
  if (!relay) {
    return
  }
  const { links, names } = store().board
  const added: BoardLink[] = []
  for (const edge of relayEdges(relay, links)) {
    const [from, to] = edge.map((id) => relay.nodes.find((n) => n.id === id))
    if (!from?.cardKey || !to?.cardKey || linkOf(relay, [...links, ...added], edge)) {
      continue
    }
    const link: BoardLink = {
      id: newBoardId(),
      from: from.cardKey,
      to: to.cardKey,
      ...autoRelation(from, to)
    }
    // The head and workers are told the relation through relay prompts, so it counts as applied.
    added.push({ ...link, appliedFingerprint: linkFingerprint(link, names) })
  }
  if (added.length > 0) {
    store().updateBoard((board) => ({ links: [...board.links, ...added] }))
  }
}

const processText = (relay: BoardRelay, terminals: readonly BoardTerminal[]): string =>
  processPrompt(
    relay,
    (node) => windowOf(node, terminals),
    relayRelations(relay, store().board.links)
  )

/** Tells the head terminal what the process is now, and the goal when one is given. */
export async function tellHead(
  terminals: readonly BoardTerminal[],
  goal?: string
): Promise<boolean> {
  ensureLinks()
  const relay = relayNow()
  const head = relay && terminalOf(headOf(relay), terminals)
  if (!relay || !head) {
    toast('헤드 노드에 터미널을 먼저 연결해 주세요')
    return false
  }
  const process = processText(relay, terminals)
  const text = [relay.told === process ? '' : process, goal ? goalPrompt(goal) : '']
    .filter(Boolean)
    .join('\n\n')
  if (!text) {
    return true
  }
  const sent = await sendToCard(head, text).catch(() => false)
  if (sent) {
    setRelay(() => ({ told: process, ...(goal ? { goal, done: undefined } : {}) }))
  } else {
    toast('헤드 터미널에 보내지 못했습니다. 창이 열려 있는지 확인해 주세요')
  }
  return sent
}

/** Whether the head still needs to hear about changes to nodes, roles or relations. */
export const headOutdated = (relay: BoardRelay, terminals: readonly BoardTerminal[]): boolean =>
  relay.told !== processText(relay, terminals)

/**
 * A relay made from a template knows its terminals only once they show up: take the workspace from the head
 * terminal, keep .dudu-relay out of git, and tell the head the process once.
 */
export async function setupFromHead(terminals: readonly BoardTerminal[]): Promise<void> {
  const relay = relayNow()
  const head = relay && terminalOf(headOf(relay), terminals)
  if (!relay || !head) {
    return
  }
  if (!relay.worktreePath) {
    setRelay(() => ({
      worktreeId: head.worktreeId,
      worktreePath: head.worktreePath,
      where: `${head.worktreePath.split('/').pop() ?? head.worktreePath}, ${head.branch}`
    }))
    void window.api.shell.duduAdeExcludeRelayDir?.(head.worktreePath)
  }
  if (relay.told === undefined) {
    await tellHead(terminals)
  }
}
