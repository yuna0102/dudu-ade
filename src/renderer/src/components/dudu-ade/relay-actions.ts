import { toast } from 'sonner'
import { uniqueWindowName } from './board-create'
import { newBoardId } from './board-layout-state'
import { sendToCard } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'
import { launchAgentWindow } from './launch-agent-window'
import { loadSkills, suggestSkills } from './skill-suggest'
import {
  headOf,
  memberOf,
  nextFile,
  parseNext,
  reportPrompt,
  resultFile,
  runningNodes,
  workerPrompt,
  type BoardRelay,
  type RelayAsk,
  type RelayNode
} from './relay'
import { ensureLinks } from './relay-head'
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
  for (const ask of asks) {
    const node = nodes.find((n) => n.id === ask.node)
    if (!node) {
      continue
    }
    const fit =
      memberOf(node.member).agent === 'claude'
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
      ? await sendToCard(terminal, prompt).catch(() => false)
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
  const sent =
    relay && head && (await sendToCard(head, reportPrompt(relay, batch)).catch(() => false))
  if (!sent) {
    toast('헤드 터미널에 알리지 못했습니다. 창이 열려 있는지 확인해 주세요')
  }
}

/** Records a node's progress; the batch's last finished node sends the report. */
export function markNode(
  id: string,
  state: 'seen' | 'done',
  terminals: readonly BoardTerminal[]
): void {
  patchNode(id, { state })
  const relay = relayNow()
  const batch = relay?.nodes.find((n) => n.id === id)?.batch
  if (state === 'done' && relay && batch !== undefined && runningNodes(relay).length === 0) {
    void reportBatch(terminals, batch)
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
      n.state === 'running' || n.state === 'seen' ? { ...n, state: 'done' } : n
    )
  }))
  void reportBatch(terminals, batch)
}

/** Reads next.json once; new asks run, wait for the user, or end the run. A later goal goes on after done. */
let reading = false

export async function readNext(terminals: readonly BoardTerminal[]): Promise<void> {
  if (reading) {
    return
  }
  reading = true
  try {
    await readNextOnce(terminals)
  } finally {
    reading = false
  }
}

async function readNextOnce(terminals: readonly BoardTerminal[]): Promise<void> {
  const relay = relayNow()
  if (!relay || runningNodes(relay).length > 0 || relay.proposal) {
    return
  }
  const read = await window.api.shell
    .duduAdeReadCodeFile?.(`${relay.worktreePath}/${nextFile(relay)}`)
    .catch(() => null)
  if (read?.status !== 'ok' || read.mtime <= relay.planMtime) {
    return
  }
  const workers = relay.nodes.filter((n) => !n.conductor).map((n) => n.id)
  const next = parseNext(read.content, workers)
  setRelay(() => ({ planMtime: read.mtime }))
  if (!next) {
    toast('헤드가 쓴 next.json 을 읽지 못했습니다. 형식이나 노드 id 를 확인해 주세요')
  } else if ('done' in next) {
    setRelay(() => ({ done: next.done }))
  } else if (relay.confirmEach || next.some((ask) => ask.pause)) {
    setRelay((r) => ({
      proposal: next.map((ask) => ({ ...ask, id: newBoardId() })),
      nodes: r.nodes.map((n) =>
        next.some((a) => a.node === n.id) ? { ...n, state: 'waiting' as const } : n
      )
    }))
  } else {
    await handOut(next, terminals)
  }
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

/** Stops the relay; every window and board link stays. */
export const stopRelay = (): void => store().updateBoard(() => ({ relay: undefined }))
