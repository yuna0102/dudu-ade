import { toast } from 'sonner'
import { buildAgentSessionContinuationPrompt } from '@/lib/agent-session-continuation'
import { useAppStore } from '@/store'
import { paneKeyOf } from './board-agent-labels'
import type { BoardLayout } from './board-layout-state'
import {
  listLocalBoardTerminals,
  readLocalTerminalTail,
  type BoardTerminal
} from './board-terminal-listing'
import type { SlotAgent } from './board-templates'
import { useDuduAdeStore } from './dudu-ade-store'
import { launchAgentWindow } from './launch-agent-window'

const TAIL_LINES = 400
const TRIES = 30

type Board = Pick<BoardLayout, 'cards' | 'names' | 'links' | 'relay'>

/** The new window stands where the old one stood: its name, lines and relay part. The old card moves beside it. */
export function takeOverCard(
  board: Board,
  from: string,
  to: string,
  name: string
): Partial<BoardLayout> {
  const at = board.cards[from]
  return {
    cards: at ? { ...board.cards, [to]: at, [from]: { ...at, x: at.x + at.w + 60 } } : board.cards,
    names: { ...board.names, [to]: name, [from]: `${name} (이전)` },
    links: board.links.map((link) => ({
      ...link,
      from: link.from === from ? to : link.from,
      to: link.to === from ? to : link.to
    })),
    ...(board.relay
      ? {
          relay: {
            ...board.relay,
            nodes: board.relay.nodes.map((node) =>
              node.cardKey === from ? { ...node, cardKey: to } : node
            )
          }
        }
      : {})
  }
}

/**
 * Carries a window's work on with another company's AI. One program cannot become another, so a new window opens with
 * the conversation so far and takes the old one's place; the old one stays until the user closes it.
 */
export async function switchAgent(args: {
  from: BoardTerminal
  name: string
  agent: SlotAgent
  model: string
  label: string
}): Promise<void> {
  const { from, name, agent, model, label } = args
  const state = useAppStore.getState()
  const status = state.agentStatusByPaneKey[paneKeyOf(from)]
  const transcriptPath = status?.providerSession?.transcriptPath ?? null
  const tail = transcriptPath
    ? null
    : await readLocalTerminalTail(from.handle, TAIL_LINES).catch(() => null)
  const context = buildAgentSessionContinuationPrompt(
    {
      sourceAgent: null,
      sourceTitle: name,
      sourceWorkingDirectory: from.worktreePath,
      transcriptPath,
      capturedText: tail?.tail.join('\n') ?? '',
      lastPrompt: status?.prompt,
      lastAssistantMessage: status?.lastAssistantMessage
    },
    'focused'
  )
  if (!context) {
    toast.error('이 창에 이어받을 대화가 없습니다. 먼저 일을 맡긴 뒤 바꿔 주세요')
    return
  }
  const tabId = launchAgentWindow({
    agent,
    model,
    worktreeId: from.worktreeId,
    name,
    prompt: `이 창은 "${name}" 창의 일을 이어받습니다. 한국어로 답해 주세요.\n\n${context}`
  })
  if (!tabId) {
    toast.error(`${label}을(를) 열지 못했습니다. 설치와 로그인을 확인해 주세요`)
    return
  }
  state.setTabCustomTitle(from.tabId, `${name} (이전)`)
  for (let tries = 0; tries < TRIES; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500))
    const made = (await listLocalBoardTerminals().catch(() => [])).find(
      (entry) => entry.tabId === tabId
    )
    if (made) {
      const store = useDuduAdeStore.getState()
      store.updateBoard((board) => takeOverCard(board, from.key, made.key, name))
      store.focusCard(made.key)
      break
    }
  }
  toast.success(`"${name}"을(를) ${label}(으)로 바꿨습니다. 지난 대화를 읽고 이어서 합니다`, {
    duration: 20_000,
    action: {
      label: '이전 창 닫기',
      onClick: () => useAppStore.getState().closeTab(from.tabId)
    }
  })
}
