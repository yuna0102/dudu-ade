import type { LiveWindow } from './dudu-ade-store-types'
import type {
  BoardKind,
  SlotAgent,
  TemplatePlan,
  TemplateSlot,
  TemplateWorktree
} from './board-templates'
import { fitsSlot, RELAY_AREA, templateRelay, type FilledSlot } from './board-template-relay'
import { useDuduAdeStore } from './dudu-ade-store'

/** How one window place is filled when the board is made. */
export type SlotChoice =
  | { mode: 'live'; key: string }
  | { mode: 'new'; agent: SlotAgent; model: string; worktreeId: string; prompt: string }
  | { mode: 'empty' }

export const SLOT_AGENT_LABEL: Record<SlotAgent, string> = {
  claude: 'Claude Code',
  codex: 'Codex',
  antigravity: 'Antigravity',
  grok: 'Grok'
}
/** Model flags only Claude Code takes here; other agents start on their own default. */
export const CLAUDE_MODELS = ['opus', 'sonnet', 'haiku', 'fable']

/** An open window that fits the place's role (by name or a known desk window) is picked; otherwise a new terminal. */
export function defaultChoices(
  slots: readonly TemplateSlot[],
  live: readonly LiveWindow[],
  worktreeId: string
): SlotChoice[] {
  const used = new Set<string>()
  return slots.map((slot) => {
    const match = live.find((window) => !used.has(window.key) && fitsSlot(window.name, slot))
    if (match) {
      used.add(match.key)
      return { mode: 'live', key: match.key }
    }
    return {
      mode: 'new',
      agent: slot.agent,
      model: slot.agent === 'claude' ? CLAUDE_MODELS[0] : '',
      worktreeId,
      prompt: slot.prompt
    }
  })
}

/** A window name not taken yet: the role, else the role with a number. */
export function uniqueWindowName(role: string, taken: ReadonlySet<string>): string {
  if (!taken.has(role)) {
    return role
  }
  let index = 2
  while (taken.has(`${role} ${index}`)) {
    index += 1
  }
  return `${role} ${index}`
}

/** Places left empty get a marked spot so the layout still shows where a window belongs. */
/**
 * Choices that can no longer be carried out become empty places: a window that closed while the dialog was open,
 * the same window picked twice (only its first place keeps it), a new terminal without a workspace.
 */
export function usableChoices(
  choices: readonly SlotChoice[],
  liveKeys: ReadonlySet<string>
): SlotChoice[] {
  const used = new Set<string>()
  return choices.map((choice) => {
    if (choice.mode === 'live') {
      if (!liveKeys.has(choice.key) || used.has(choice.key)) {
        return { mode: 'empty' }
      }
      used.add(choice.key)
    }
    return choice.mode === 'new' && !choice.worktreeId ? { mode: 'empty' } : choice
  })
}

export function planWithPlaceholders(
  plan: TemplatePlan,
  choices: readonly SlotChoice[]
): TemplatePlan {
  const placeholders = (plan.slots ?? []).flatMap((slot, index) =>
    choices[index]?.mode === 'empty'
      ? [
          {
            area: slot.area,
            note: {
              kind: 'sticky' as const,
              text: `${slot.role} 자리입니다. "보드에 없는 창 추가"에서 창을 이 자리로 옮깁니다.`,
              items: []
            },
            at: { ...slot.at, h: Math.min(slot.at.h, 220) }
          }
        ]
      : []
  )
  return { ...plan, pieces: [...plan.pieces, ...placeholders] }
}

/**
 * Adds the board and fills its window places: open windows go straight to their place (they stay on their other
 * boards too), new terminals are launched and moved to their place once they are listed.
 */
export function createBoardWithWindows(args: {
  name: string
  kind: BoardKind
  worktrees: TemplateWorktree[]
  plan: TemplatePlan
  choices: readonly SlotChoice[]
  launch: (slot: TemplateSlot, choice: Extract<SlotChoice, { mode: 'new' }>) => string | null
  /** Make the template's default relay from the filled places (on unless the user turned it off). */
  withRelay?: boolean
}): number {
  const { name, kind, worktrees, plan, choices, launch, withRelay = true } = args
  let failed = 0
  const store = useDuduAdeStore.getState()
  store.addBoard(name, kind, worktrees, planWithPlaceholders(plan, choices))
  const board = useDuduAdeStore.getState().board
  const pendingSlots: NonNullable<typeof board.pendingSlots> = []
  const filled: FilledSlot[] = []
  ;(plan.slots ?? []).forEach((slot, index) => {
    const choice = choices[index]
    const categoryId = board.categories[slot.area]?.id ?? null
    if (choice?.mode === 'live') {
      filled[index] = { key: choice.key }
      store.showTerminal(choice.key, slot.at)
      if (categoryId) {
        store.assignCategory([choice.key], categoryId)
      }
    } else if (choice?.mode === 'new') {
      let tabId: string | null = null
      try {
        tabId = launch(slot, choice)
      } catch {
        tabId = null
      }
      if (!tabId) {
        failed += 1
      } else {
        pendingSlots.push({ tabId, at: slot.at, categoryId, since: Date.now() })
        filled[index] = { tabId, model: choice.model, agent: choice.agent }
      }
    }
  })
  const worktreeId =
    choices.find((c): c is Extract<SlotChoice, { mode: 'new' }> => c.mode === 'new')?.worktreeId ??
    worktrees[0]?.id ??
    ''
  // The template's default relay: its window places become the process's nodes.
  const relay = withRelay ? templateRelay(kind, plan.slots ?? [], filled, worktreeId) : undefined
  if (pendingSlots.length > 0 || relay) {
    store.updateBoard(() => ({
      ...(pendingSlots.length > 0 ? { pendingSlots } : {}),
      ...(relay ? { relay } : {})
    }))
  }
  const beside = plan.areas.find((area) => area.name === RELAY_AREA)
  if (relay && beside) {
    // Under its terminals; left to itself the card lands in the middle of the screen, over other cards.
    store.addNote('relay', { x: beside.x, y: beside.y + beside.h + 60 })
  }
  return failed
}
