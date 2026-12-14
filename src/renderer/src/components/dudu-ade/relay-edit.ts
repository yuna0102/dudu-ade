import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { sendToCard } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import { memberOf, runningSteps, workerPrompt, type BoardRelay, type RelayAsk } from './relay'
import { openWindow, relayNow, setRelay, slotNextTo, takenNames } from './relay-actions'

const windowOf = (terminals: readonly BoardTerminal[], tabId?: string): BoardTerminal | undefined =>
  terminals.find((terminal) => tabId && terminal.tabId === tabId)

const say = (terminal: BoardTerminal | undefined, text: string): Promise<boolean> =>
  terminal ? sendToCard(terminal, text).catch(() => false) : Promise.resolve(false)

/** New goal: saved, and the conductor is told so it can re-plan. */
export async function editGoal(goal: string, terminals: readonly BoardTerminal[]): Promise<void> {
  const relay = relayNow()
  if (!relay || !goal.trim() || goal.trim() === relay.goal) {
    return
  }
  setRelay(() => ({ goal: goal.trim() }))
  await say(
    windowOf(terminals, relay.conductorTab),
    `[릴레이] 목표가 바뀌었습니다: ${goal.trim()}. 남은 계획을 다시 살펴 주세요.`
  )
}

/** The conductor is a Claude window, so a model change is sent to it as /model. */
export async function editConductor(
  member: string,
  terminals: readonly BoardTerminal[]
): Promise<void> {
  const relay = relayNow()
  if (!relay || member === relay.conductor || memberOf(member).agent !== 'claude') {
    return
  }
  setRelay(() => ({ conductor: member }))
  await say(windowOf(terminals, relay.conductorTab), `/model ${memberOf(member).model}`)
}

/**
 * Edits a handed-out step. Role renames its window; a new ask is sent to a running window; a model change is
 * /model within Claude, and a different AI reopens the work in a new window (the old one stays open).
 */
export async function editStep(
  id: string,
  patch: Pick<RelayAsk, 'member' | 'role' | 'ask'>,
  terminals: readonly BoardTerminal[]
): Promise<void> {
  const relay = relayNow()
  const index = relay?.steps.findIndex((step) => step.id === id) ?? -1
  if (!relay || index < 0) {
    return
  }
  const step = relay.steps[index]
  const win = windowOf(terminals, step.tabId)
  const live = step.state === 'running' || step.state === 'seen'
  const next = {
    ...step,
    ...patch,
    role: patch.role.trim() || step.role,
    ask: patch.ask.trim() || step.ask
  }
  const from = memberOf(step.member)
  const to = memberOf(next.member)
  if (next.member !== step.member && from.agent !== to.agent) {
    const edited: BoardRelay = {
      ...relay,
      steps: relay.steps.map((s, at) => (at === index ? next : s))
    }
    const tabId = openWindow(
      relay,
      next.member,
      next.role,
      workerPrompt(edited, index),
      takenNames()
    )
    if (!tabId) {
      return
    }
    useDuduAdeStore.getState().updateBoard((board) => ({
      relay: board.relay && {
        ...board.relay,
        steps: board.relay.steps.map((s) =>
          s.id === id ? { ...next, tabId, state: 'running' as const } : s
        )
      },
      pendingSlots: [
        ...(board.pendingSlots ?? []),
        ...(win ? slotNextTo(win.key, tabId, next.role, 1) : [])
      ]
    }))
    toast(`${next.role} 을 ${to.id} 새 창에 다시 맡겼습니다. 이전 창은 그대로 둡니다`)
    return
  }
  setRelay((r) => ({ steps: r.steps.map((s) => (s.id === id ? next : s)) }))
  if (next.member !== step.member && to.agent === 'claude') {
    await say(win, `/model ${to.model}`)
  }
  if (next.role !== step.role && step.tabId) {
    useAppStore.getState().setTabCustomTitle(step.tabId, next.role)
  }
  if (next.ask !== step.ask && live) {
    await say(win, `[릴레이] 요청이 바뀌었습니다: ${next.ask}`)
  }
}

/** Stops following a step; its window stays open. */
export function removeStep(id: string): void {
  const relay = relayNow()
  const step = relay?.steps.find((s) => s.id === id)
  if (!relay || !step) {
    return
  }
  setRelay((r) => ({ steps: r.steps.filter((s) => s.id !== id) }))
  const left = relayNow()
  if (
    (step.state === 'running' || step.state === 'seen') &&
    left &&
    runningSteps(left).length === 0
  ) {
    toast(
      '진행 중인 담당을 뺐습니다. 지휘에게는 알리지 않았으니 필요하면 지휘 창에 직접 말해 주세요'
    )
  }
}

export const editProposal = (id: string, patch: Pick<RelayAsk, 'member' | 'role' | 'ask'>): void =>
  setRelay((r) => ({
    proposal: r.proposal?.map((ask) =>
      ask.id === id
        ? { ...ask, ...patch, reuse: patch.member === ask.member ? ask.reuse : undefined }
        : ask
    )
  }))

export const removeProposal = (id: string): void =>
  setRelay((r) => {
    const rest = r.proposal?.filter((ask) => ask.id !== id)
    return { proposal: rest && rest.length > 0 ? rest : undefined }
  })

export const setNodeIcon = (nodeId: string, icon: string): void =>
  setRelay((r) => ({ icons: { ...r.icons, [nodeId]: icon } }))

export const moveNode = (nodeId: string, at: { x: number; y: number }): void =>
  setRelay((r) => ({ layout: { ...r.layout, [nodeId]: at } }))

const same = (a: [string, string], b: [string, string]): boolean => a[0] === b[0] && a[1] === b[1]

export const addLink = (from: string, to: string): void =>
  setRelay((r) => {
    const links = r.links ?? { add: [], hide: [] }
    const link: [string, string] = [from, to]
    return {
      links: {
        add: links.add.some((l) => same(l, link)) ? links.add : [...links.add, link],
        hide: links.hide.filter((l) => !same(l, link))
      }
    }
  })

/** A link the user added goes away; a drawn one is hidden. */
export const removeLink = (from: string, to: string): void =>
  setRelay((r) => {
    const links = r.links ?? { add: [], hide: [] }
    const link: [string, string] = [from, to]
    const added = links.add.some((l) => same(l, link))
    return {
      links: {
        add: links.add.filter((l) => !same(l, link)),
        hide: added ? links.hide : [...links.hide, link]
      }
    }
  })

export const resetFlowLayout = (): void => setRelay(() => ({ layout: undefined, links: undefined }))
