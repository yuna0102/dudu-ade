import { toast } from 'sonner'
import { newBoardId } from './board-layout-state'
import { replyHow, sendToCard, type LinkEnd } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'
import type { SlotAgent } from './board-templates'
import { useDuduAdeStore } from './dudu-ade-store'
import { presetOf, type HandoffTask } from './handoff'
import { launchAgentWindow } from './launch-agent-window'

/** A handoff leaves a labeled line between the two cards, unless the same line is already there. */
export function addHandoffLink(from: string, to: string, label: string): void {
  useDuduAdeStore
    .getState()
    .updateBoard((board) =>
      board.links.some((link) => link.from === from && link.to === to)
        ? {}
        : { links: [...board.links, { id: newBoardId(), from, to, label }] }
    )
}

const endOf = (terminal: BoardTerminal, name: string): LinkEnd => ({
  name,
  handle: terminal.handle,
  isChat: !!terminal.chat,
  chatSessionId: terminal.chat?.sessionId
})

export type HandoffTarget =
  | {
      kind: 'window'
      terminal: BoardTerminal
      name: string
      applyPreset: boolean
      model?: string
      effort?: string
    }
  | {
      kind: 'new'
      agent: SlotAgent
      model: string
      effort?: string
      name: string
      worktreeId: string
    }

/**
 * Sends the handoff. An open Claude or Antigravity window can first switch to the stage's model and effort; a new
 * window opens with the text as its first prompt and goes next to the sending card.
 */
export async function sendHandoff(args: {
  from: BoardTerminal
  fromName: string
  task: HandoffTask
  text: string
  reply: boolean
  target: HandoffTarget
}): Promise<boolean> {
  const { from, fromName, task, target } = args
  const text = args.reply ? `${args.text}\n${replyHow(endOf(from, fromName))}` : args.text
  const label = presetOf(task).label
  if (target.kind === 'window') {
    if (target.applyPreset) {
      const preset = presetOf(task)
      const nextModel = (target.model ?? preset.model).trim()
      const nextEffort = (target.effort ?? preset.effort).trim()
      if (nextModel) {
        await sendToCard(target.terminal, `/model ${nextModel}`)
      }
      if (nextEffort) {
        await sendToCard(target.terminal, `/effort ${nextEffort}`)
      }
    }
    const sent = await sendToCard(target.terminal, text, from.handle).catch(() => false)
    if (sent) {
      addHandoffLink(from.key, target.terminal.key, label)
    }
    toast(sent ? `${target.name} 에 넘겼습니다` : `${target.name} 에 보내지 못했습니다`)
    return sent
  }
  const tabId = launchAgentWindow({
    agent: target.agent,
    model: target.model,
    effort: target.effort,
    worktreeId: target.worktreeId,
    name: target.name,
    prompt: text
  })
  if (!tabId) {
    toast('새 창을 열지 못했습니다. 작업 공간을 확인해 주세요.')
    return false
  }
  const store = useDuduAdeStore.getState()
  const at = store.board.cards[from.key]
  if (at) {
    store.updateBoard((board) => ({
      pendingSlots: [
        ...(board.pendingSlots ?? []),
        {
          tabId,
          at: { ...at, x: at.x + at.w + 80 },
          categoryId: null,
          since: Date.now(),
          link: { from: from.key, label }
        }
      ]
    }))
  }
  toast(`${target.name} 창을 열고 넘겼습니다`)
  return true
}
