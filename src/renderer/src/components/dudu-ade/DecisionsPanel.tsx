import { useState } from 'react'
import { ArrowUpRight, Check } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { isImeOwnedKeyboardEvent } from '@/lib/ime-composition-keyboard-event'
import { useAppStore } from '@/store'
import { NativeChatInteractiveCard } from '../native-chat/NativeChatInteractiveCard'
import { useNativeChatInteractivePromptCard } from '../native-chat/use-native-chat-interactive-prompt-card'
import { useNativeChatInteractiveSend } from '../native-chat/use-native-chat-interactive-send'
import { formatRelativeKo, useNowEveryMinute } from './asset-time-label'
import { askOf } from './ask-of'
import { paneKeyOf } from './board-agent-labels'
import { sendToCard } from './board-link-send'
import { useBoardLive } from './board-live'
import type { BoardTerminal } from './board-terminal-listing'
import { cardDisplayTitle } from './BoardTerminalCard'
import type { DecisionItem } from './decision-items'
import { useDuduAdeStore } from './dudu-ade-store'
import { useDismissed } from './inbox-dismissed'
import { useInboxItems } from './use-inbox-items'

const NO_MESSAGES: [] = []

/** A question the agent put as choices: answered right here, as if in its own window. */
function Choices({
  terminal,
  onDone,
  otherwise
}: {
  terminal: BoardTerminal
  onDone: () => void
  otherwise: React.ReactNode
}): React.JSX.Element {
  const paneKey = paneKeyOf(terminal)
  const agent = useAppStore((s) => s.agentStatusByPaneKey[paneKey]?.agentType ?? 'claude')
  const card = useNativeChatInteractivePromptCard({
    paneKey,
    messages: NO_MESSAGES,
    transcriptSettled: true
  })
  const send = useNativeChatInteractiveSend(paneKey, terminal.ptyId, agent)
  return card ? (
    <NativeChatInteractiveCard card={card} send={send} onDismiss={onDone} />
  ) : (
    <>{otherwise}</>
  )
}

function Reply({
  terminal,
  onDone
}: {
  terminal: BoardTerminal
  onDone: () => void
}): React.JSX.Element {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const send = async (): Promise<void> => {
    if (!text.trim() || sending) {
      return
    }
    setSending(true)
    const sent = await sendToCard(terminal, text.trim()).catch(() => false)
    setSending(false)
    if (sent) {
      onDone()
      toast.success('답을 보냈습니다')
    } else {
      toast.error('보내지 못했습니다. 창이 열려 있는지 확인해 주세요')
    }
  }
  return (
    <div className="flex items-end gap-1.5">
      <Textarea
        rows={1}
        value={text}
        aria-label="답"
        placeholder="답을 적어 주세요"
        className="max-h-32 min-h-9 flex-1 resize-none text-xs"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !isImeOwnedKeyboardEvent(event)) {
            event.preventDefault()
            void send()
          }
        }}
      />
      <Button size="sm" disabled={!text.trim() || sending} onClick={() => void send()}>
        보내기
      </Button>
    </div>
  )
}

function Decision({
  item,
  terminal,
  now
}: {
  item: DecisionItem
  terminal: BoardTerminal
  now: number
}): React.JSX.Element {
  const names = useDuduAdeStore((s) => s.board.names)
  const boardId = useDuduAdeStore((s) => s.board.id)
  const focusCard = useDuduAdeStore((s) => s.focusCard)
  const dismiss = useDismissed((s) => s.dismiss)
  const { meta } = useBoardLive()
  const info = meta.get(terminal.key)
  // The whole question; the board's note is cut to one line.
  const reply = useDuduAdeStore((s) => s.terminalModels[paneKeyOf(terminal)]?.reply?.text)
  const question = useAppStore((s) =>
    askOf(s.agentStatusByPaneKey[paneKeyOf(terminal)]?.lastAssistantMessage || reply)
  )
  const done = (): void => dismiss(`${boardId}:${item.key}`)
  const asked = item.kind === 'question'
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border bg-background p-3">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-xs font-semibold">
          {cardDisplayTitle(terminal, names)}
        </span>
        {info?.since ? (
          <span className="shrink-0 text-2xs text-muted-foreground">
            {formatRelativeKo(info.since, now)}
          </span>
        ) : null}
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="이 창으로 이동"
          title="이 창으로 이동"
          onClick={() => focusCard(terminal.key)}
        >
          <ArrowUpRight />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="답하지 않고 빼기"
          title="답하지 않고 목록에서 뺍니다"
          onClick={done}
        >
          <Check />
        </Button>
      </div>
      {asked ? (
        <>
          <p className="max-h-60 overflow-y-auto scrollbar-sleek text-sm leading-relaxed break-words break-keep whitespace-pre-wrap select-text">
            {question ?? item.detail}
          </p>
          <Reply terminal={terminal} onDone={done} />
        </>
      ) : (
        <div className="-mx-3 [&_[data-native-chat-approval-card]]:border-0">
          <Choices
            terminal={terminal}
            onDone={done}
            otherwise={
              <div className="flex flex-col items-start gap-2 px-3">
                <p className="text-sm leading-relaxed break-words">{item.detail ?? item.reason}</p>
                <Button size="sm" onClick={() => focusCard(terminal.key)}>
                  창에서 답하기
                </Button>
              </div>
            }
          />
        </div>
      )}
    </li>
  )
}

/** Every window that stopped to ask something, with a place to answer it. */
export function DecisionsPanel(): React.JSX.Element {
  const items = useInboxItems().filter((item) => item.level === 'high')
  const { terminals } = useBoardLive()
  const now = useNowEveryMinute()
  const focusCard = useDuduAdeStore((s) => s.focusCard)
  const byKey = new Map(terminals.map((terminal) => [terminal.key, terminal]))
  if (items.length === 0) {
    return (
      <p className="p-4 text-sm leading-relaxed break-keep text-muted-foreground">
        지금 답을 기다리는 터미널이 없습니다. 터미널이 묻거나 허락을 구하면 여기에 바로 뜨고, 그
        자리에서 답할 수 있습니다
      </p>
    )
  }
  return (
    <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto scrollbar-sleek p-2">
      {items.map((item) => {
        const terminal = byKey.get(item.cardKey)
        return terminal && item.kind ? (
          <Decision key={item.key} item={item} terminal={terminal} now={now} />
        ) : (
          <li key={item.key} className="rounded-xl border border-border bg-background p-3 text-sm">
            <p>{item.reason}</p>
            <Button size="sm" className="mt-2" onClick={() => focusCard(item.cardKey)}>
              창에서 답하기
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
