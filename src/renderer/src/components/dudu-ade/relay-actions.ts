import { toast } from 'sonner'
import { uniqueWindowName } from './board-create'
import { newBoardId } from './board-layout-state'
import { sendToCard } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import { launchAgentWindow } from './launch-agent-window'
import {
  conductorPrompt,
  memberOf,
  nextFile,
  resultFile,
  parseNext,
  reportPrompt,
  runningSteps,
  workerPrompt,
  type BoardRelay,
  type RelayAsk,
  type RelayStep
} from './relay'

export const relayNow = (): BoardRelay | undefined => useDuduAdeStore.getState().board.relay

export const setRelay = (patch: (relay: BoardRelay) => Partial<BoardRelay>): void =>
  useDuduAdeStore
    .getState()
    .updateBoard((board) =>
      board.relay ? { relay: { ...board.relay, ...patch(board.relay) } } : {}
    )

export type Slot = NonNullable<
  ReturnType<typeof useDuduAdeStore.getState>['board']['pendingSlots']
>[number]

/** A new window's place: right of a card, stacked when several open at once, with a labeled line from it. */
export function slotNextTo(fromKey: string, tabId: string, label: string, row: number): Slot[] {
  const at = useDuduAdeStore.getState().board.cards[fromKey]
  return at
    ? [
        {
          tabId,
          at: { ...at, x: at.x + at.w + 80, y: at.y + row * (at.h + 40) },
          categoryId: null,
          since: Date.now(),
          link: { from: fromKey, label }
        }
      ]
    : []
}

export function openWindow(
  relay: BoardRelay,
  memberId: string,
  role: string,
  prompt: string,
  taken: Set<string>
): string | null {
  const member = memberOf(memberId)
  const name = uniqueWindowName(role, taken)
  taken.add(name)
  const tabId = launchAgentWindow({
    agent: member.agent,
    model: member.model,
    worktreeId: relay.worktreeId,
    name,
    prompt
  })
  if (!tabId) {
    toast(`${role} 창을 열지 못했습니다. 작업 공간을 확인해 주세요.`)
  }
  return tabId
}

export const takenNames = (): Set<string> =>
  new Set(Object.values(useDuduAdeStore.getState().board.names ?? {}))

/** Keeps .dudu-relay out of git, then opens the conductor next to the starting card. */
export function startRelay(relay: BoardRelay): boolean {
  void window.api.shell.duduAdeExcludeRelayDir?.(relay.worktreePath).then((ok) => {
    if (!ok) {
      toast('.dudu-relay 를 git 제외에 넣지 못했습니다. 커밋할 때 빼 주세요')
    }
  })
  const tabId = openWindow(relay, relay.conductor, '지휘', conductorPrompt(relay), takenNames())
  if (!tabId) {
    return false
  }
  useDuduAdeStore.getState().updateBoard((board) => ({
    relay: { ...relay, conductorTab: tabId },
    pendingSlots: [...(board.pendingSlots ?? []), ...slotNextTo(relay.fromKey, tabId, '지휘', 0)]
  }))
  toast('지휘 창을 열었습니다. 과업을 나눠 담당을 정합니다')
  return true
}

/** Hands a batch of steps out at once: an earlier worker's window when reuse names it, otherwise new windows. */
export async function runSteps(
  asks: RelayAsk[],
  terminals: readonly BoardTerminal[]
): Promise<void> {
  const relay = relayNow()
  if (!relay || asks.length === 0) {
    return
  }
  const batch = (relay.steps.at(-1)?.batch ?? -1) + 1
  const start = relay.steps.length
  const planned: BoardRelay = {
    ...relay,
    proposal: undefined,
    steps: [
      ...relay.steps,
      ...asks.map((ask, offset): RelayStep => ({
        ...ask,
        id: ask.id ?? newBoardId(),
        file: resultFile(relay, start + offset, ask.role),
        batch
      }))
    ]
  }
  const conductorKey = terminals.find((t) => t.tabId === relay.conductorTab)?.key ?? relay.fromKey
  const taken = takenNames()
  const slots: Slot[] = []
  const tabs: (string | null)[] = []
  for (const [offset, ask] of asks.entries()) {
    const prompt = workerPrompt(planned, start + offset)
    const again = ask.reuse
      ? relay.steps.findLast((s) => s.role === ask.reuse && s.tabId)
      : undefined
    const reused = terminals.find((t) => again && t.tabId === again.tabId)
    if (reused && (await sendToCard(reused, prompt).catch(() => false))) {
      tabs.push(reused.tabId)
      continue
    }
    const tabId = openWindow(relay, ask.member, ask.role, prompt, taken)
    tabs.push(tabId)
    if (tabId) {
      slots.push(...slotNextTo(conductorKey, tabId, ask.role, slots.length))
    }
  }
  const failed = asks.filter((_, at) => !tabs[at])
  useDuduAdeStore.getState().updateBoard((board) => ({
    relay: {
      ...planned,
      steps: planned.steps
        .map((step, at) =>
          at < start
            ? step
            : { ...step, tabId: tabs[at - start] ?? undefined, state: 'running' as const }
        )
        .filter((step, at) => at < start || !!step.tabId),
      proposal: failed.length > 0 ? failed : undefined
    },
    pendingSlots: [...(board.pendingSlots ?? []), ...slots]
  }))
}

/** Tells the conductor once every step of the running batch is done. */
async function reportBatch(terminals: readonly BoardTerminal[], batch: number): Promise<void> {
  const relay = relayNow()
  const conductor = terminals.find((t) => relay && t.tabId === relay.conductorTab)
  const sent =
    relay &&
    conductor &&
    (await sendToCard(conductor, reportPrompt(relay, batch)).catch(() => false))
  if (!sent) {
    toast('지휘 창에 알리지 못했습니다. 지휘 창이 열려 있는지 확인해 주세요')
  }
}

/** Records a step's progress; the batch's last finished step sends the report. */
export function markStep(
  index: number,
  state: 'seen' | 'done',
  terminals: readonly BoardTerminal[]
): void {
  setRelay((relay) => ({ steps: relay.steps.map((s, at) => (at === index ? { ...s, state } : s)) }))
  const relay = relayNow()
  if (state === 'done' && relay && runningSteps(relay).length === 0) {
    void reportBatch(terminals, relay.steps[index].batch)
  }
}

/** The user says the running steps are done (for windows whose status cannot be read). */
export function finishRunning(terminals: readonly BoardTerminal[]): void {
  const relay = relayNow()
  const batch = relay ? runningSteps(relay)[0]?.batch : undefined
  if (!relay || batch === undefined) {
    return
  }
  setRelay((r) => ({
    steps: r.steps.map((s) =>
      s.state === 'running' || s.state === 'seen' ? { ...s, state: 'done' } : s
    )
  }))
  void reportBatch(terminals, batch)
}

/** Reads next.json once; new steps run, wait for the user, or end the relay. */
export async function readNext(terminals: readonly BoardTerminal[]): Promise<void> {
  const relay = relayNow()
  if (!relay || runningSteps(relay).length > 0 || relay.proposal || relay.done) {
    return
  }
  const read = await window.api.shell
    .duduAdeReadCodeFile?.(`${relay.worktreePath}/${nextFile(relay)}`)
    .catch(() => null)
  if (read?.status !== 'ok' || read.mtime <= relay.planMtime) {
    return
  }
  const next = parseNext(read.content, relay.members)
  setRelay(() => ({ planMtime: read.mtime }))
  if (!next) {
    toast('지휘 창이 쓴 next.json 을 읽지 못했습니다. 형식이나 담당 이름을 확인해 주세요')
  } else if ('done' in next) {
    setRelay(() => ({ done: next.done }))
  } else if (relay.confirmEach || next.some((ask) => ask.pause)) {
    setRelay(() => ({ proposal: next.map((ask) => ({ ...ask, id: newBoardId() })) }))
  } else {
    await runSteps(next, terminals)
  }
}

/** Stops tracking; every window stays open. */
export const stopRelay = (): void =>
  useDuduAdeStore.getState().updateBoard(() => ({ relay: undefined }))
