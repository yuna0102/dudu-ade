import { toast } from 'sonner'
import { uniqueWindowName } from './board-create'
import { sendToCard } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'
import { launchAgentWindow } from './launch-agent-window'
import { loadSkills, suggestSkills } from './skill-suggest'
import {
  headOf,
  memberOf,
  reportPrompt,
  resultFile,
  runningNodes,
  workerPrompt,
  type BoardRelay,
  type RelayAsk,
  type RelayNode
} from './relay'
import { ensureLinks } from './relay-head'
import { parseEvidence } from './relay-evidence'
import { relayRelations } from './relay-process'
import { patchNode, relayNow, setRelay, store, terminalOf } from './relay-store'

export { ensureLinks, headOutdated, tellHead } from './relay-head'
export { patchNode, relayNow, setRelay, terminalOf } from './relay-store'

/** Opens a window for a node and binds it once it shows up on the board. */
export function openNodeWindow(
  nodeId: string,
  opts: { member: string; worktreeId: string; name: string; prompt?: string }
): string | null {
  const relay = relayNow()
  const member = memberOf(opts.member)
  const name = uniqueWindowName(opts.name, new Set(Object.values(store().board.names ?? {})))
  const tabId =
    relay &&
    launchAgentWindow({
      agent: member.agent,
      model: member.model,
      worktreeId: opts.worktreeId,
      name,
      prompt: opts.prompt ?? ''
    })
  if (!tabId || !relay) {
    toast(`${opts.name} 창을 열지 못했습니다. 작업 공간을 확인해 주세요.`)
    return null
  }
  const head = headOf(relay)?.cardKey
  const at = head ? store().board.cards[head] : undefined
  patchNode(nodeId, { pendingTab: tabId, cardKey: undefined, member: opts.member })
  if (at) {
    store().updateBoard((board) => ({
      pendingSlots: [
        ...(board.pendingSlots ?? []),
        {
          tabId,
          at: { ...at, x: at.x + at.w + 80, y: at.y },
          categoryId: null,
          since: Date.now()
        }
      ]
    }))
  }
  return tabId
}

/** A window opened for a node appeared on the board: the node is that terminal now. */
export function bindPending(terminals: readonly BoardTerminal[]): void {
  const relay = relayNow()
  for (const node of relay?.nodes ?? []) {
    const found = node.pendingTab && terminals.find((t) => t.tabId === node.pendingTab)
    if (found) {
      patchNode(node.id, { cardKey: found.key, pendingTab: undefined })
      ensureLinks()
    }
  }
}

/** Hands a batch out at once: each ask goes into its node's terminal, or a new window when none is bound. */
export async function handOut(
  asks: RelayAsk[],
  terminals: readonly BoardTerminal[]
): Promise<void> {
  const relay = relayNow()
  if (!relay || asks.length === 0) {
    return
  }
  const batch = relay.batch + 1
  const nodes = relay.nodes.map((node) => {
    const ask = asks.find((a) => a.node === node.id)
    return ask
      ? {
          ...node,
          ask: ask.ask,
          batch,
          file: resultFile(relay, batch, `${node.id}-${node.role}`),
          sentAt: Date.now(),
          state: 'running' as const
        }
      : node.state === 'waiting'
        ? { ...node, state: undefined }
        : node
  })
  const planned: BoardRelay = { ...relay, nodes, batch, proposal: undefined, done: undefined }
  setRelay(() => ({ nodes, batch, proposal: undefined, done: undefined }))
  const relations = relayRelations(planned, store().board.links)
  const skills = await loadSkills()
  const headHandle = terminalOf(headOf(planned), terminals)?.handle
  for (const ask of asks) {
    const node = nodes.find((n) => n.id === ask.node)
    if (!node) {
      continue
    }
    const agent = memberOf(node.member).agent
    const fit =
      agent === 'claude' || agent === 'antigravity'
        ? suggestSkills(`${node.role} ${ask.ask}`, skills)
        : []
    const prompt =
      workerPrompt(planned, node, relations) +
      (fit.length > 0
        ? `\n참고할 스킬: ${fit.map((skill) => skill.name).join(', ')} (맞으면 먼저 읽고 진행해 주세요)`
        : '')
    const terminal = terminalOf(node, terminals)
    // A bound terminal that failed to take the prompt keeps its node; only an unbound node opens a window.
    const ok = terminal
      ? await sendToCard(terminal, prompt, headHandle).catch(() => false)
      : !!openNodeWindow(node.id, {
          member: node.member,
          worktreeId: relay.worktreeId,
          name: node.role,
          prompt
        })
    if (!ok) {
      if (terminal) {
        toast(`${node.role} 터미널에 보내지 못했습니다. 노드 팝오버에서 다시 보내 주세요`)
      }
      patchNode(node.id, { state: undefined, file: undefined, batch: undefined })
    }
  }
}

/** Tells the head once every node of the running batch is done. */
async function reportBatch(terminals: readonly BoardTerminal[], batch: number): Promise<void> {
  const relay = relayNow()
  const head = relay && terminalOf(headOf(relay), terminals)
  const doneNode = relay?.nodes.find((n) => n.batch === batch && n.cardKey)
  const fromHandle = doneNode ? terminalOf(doneNode, terminals)?.handle : undefined
  const sent =
    relay &&
    head &&
    (await sendToCard(head, reportPrompt(relay, batch), fromHandle).catch(() => false))
  if (!sent) {
    toast('헤드 터미널에 알리지 못했습니다. 창이 열려 있는지 확인해 주세요')
  }
}

/** The node's result file, or null while it is not written yet. */
const readResult = async (relay: BoardRelay, node: RelayNode): Promise<string | null> => {
  if (!node.file || !relay.worktreePath) {
    return ''
  }
  const read = await window.api.shell
    .duduAdeReadCodeFile?.(`${relay.worktreePath}/${node.file}`)
    .catch(() => null)
  return read?.status === 'ok' ? read.content : null
}

/**
 * Records a node's progress. A quiet window counts as done only once its result file exists, so a window that
 * paused for a moment is not reported as finished. The batch's last finished node sends the report.
 */
export async function markNode(
  id: string,
  state: 'seen' | 'done',
  terminals: readonly BoardTerminal[],
  /** The result file already read by the caller. */
  content?: string
): Promise<void> {
  const before = relayNow()
  const node = before?.nodes.find((n) => n.id === id)
  if (state === 'done' && node?.state === 'done') {
    return
  }
  const result =
    content !== undefined
      ? content
      : state === 'done' && before && node
        ? await readResult(before, node)
        : ''
  if (result === null) {
    patchNode(id, { awaitingFile: true })
    return
  }
  patchNode(id, {
    state,
    awaitingFile: undefined,
    ...(state === 'done' ? { limited: undefined } : {}),
    ...(result ? { evidence: parseEvidence(result) } : {})
  })
  const relay = relayNow()
  const batch = relay?.nodes.find((n) => n.id === id)?.batch
  if (state === 'done' && relay && batch !== undefined && runningNodes(relay).length === 0) {
    void reportBatch(terminals, batch)
  }
}

/** Nodes waiting for their result file: done as soon as it shows up. */
export async function checkResults(terminals: readonly BoardTerminal[]): Promise<void> {
  const relay = relayNow()
  for (const node of relay?.nodes.filter((n) => n.awaitingFile) ?? []) {
    const content = relay ? await readResult(relay, node) : null
    if (content !== null) {
      await markNode(node.id, 'done', terminals, content)
    }
  }
}

/** The user says the running nodes are done (for windows whose status cannot be read). */
export function finishRunning(terminals: readonly BoardTerminal[]): void {
  const relay = relayNow()
  const batch = relay ? runningNodes(relay)[0]?.batch : undefined
  if (!relay || batch === undefined) {
    return
  }
  setRelay((r) => ({
    nodes: r.nodes.map((n) =>
      n.state === 'running' || n.state === 'seen'
        ? { ...n, state: 'done', awaitingFile: undefined, limited: undefined }
        : n
    )
  }))
  void reportBatch(terminals, batch)
}

/** Sends the user's own line straight into a node's terminal. */
export async function quickSend(
  node: RelayNode,
  text: string,
  terminals: readonly BoardTerminal[]
): Promise<boolean> {
  const terminal = terminalOf(node, terminals)
  const sent = !!terminal && (await sendToCard(terminal, text).catch(() => false))
  toast(sent ? `${node.role} 터미널에 보냈습니다` : '터미널에 보내지 못했습니다')
  return sent
}

/** A node's AI hit its usage limit (true) or the limit lifted (false); a lifted limit tells the window to go on. */
export async function setLimited(
  id: string,
  limited: boolean,
  terminals: readonly BoardTerminal[]
): Promise<void> {
  const node = relayNow()?.nodes.find((n) => n.id === id)
  if (!node || !!node.limited === limited) {
    return
  }
  patchNode(id, { limited: limited || undefined })
  const terminal = !limited ? terminalOf(node, terminals) : undefined
  if (terminal) {
    const sent = await sendToCard(
      terminal,
      '[릴레이] 사용 한도가 풀렸습니다. 멈춘 곳부터 하던 일을 이어서 진행해 주세요.'
    ).catch(() => false)
    toast(
      sent
        ? `${node.role}: 한도가 풀려 이어서 진행합니다`
        : `${node.role} 터미널에 재개를 보내지 못했습니다`
    )
  }
}

/** Stops the relay; every window and board link stays. */
export const stopRelay = (): void => store().updateBoard(() => ({ relay: undefined }))
