import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useDismissed } from './inbox-dismissed'
import { paneKeyOf } from './board-agent-labels'
import { useBoardLive } from './board-live'
import { cardDisplayTitle } from './BoardTerminalCard'
import type { DecisionItem } from './decision-items'
import { useDuduAdeStore } from './dudu-ade-store'

const BAR = { high: 'bg-red-400', medium: 'bg-amber-400', low: 'bg-muted-foreground/50' }
const LABEL = { high: '결정 필요', medium: '확인 필요', low: '끝남' }

/** Rows of what waits on the user, most urgent first; a row jumps to its window. Shared by the card and the inbox. */
export function DecisionList({
  items,
  onPick
}: {
  items: DecisionItem[]
  onPick?: () => void
}): React.JSX.Element {
  const { terminals } = useBoardLive()
  const names = useDuduAdeStore((s) => s.board.names)
  const models = useDuduAdeStore((s) => s.terminalModels)
  const focusCard = useDuduAdeStore((s) => s.focusCard)
  const boardId = useDuduAdeStore((s) => s.board.id)
  const dismiss = useDismissed((s) => s.dismiss)
  const byKey = new Map(terminals.map((terminal) => [terminal.key, terminal]))
  return (
    <>
      {items.length === 0 ? (
        <div className="p-3 text-muted-foreground">지금 나를 기다리는 창이 없습니다</div>
      ) : (
        <ul className="min-h-0 flex-1 overflow-auto scrollbar-sleek">
          {items.map((item) => {
            const terminal = byKey.get(item.cardKey)
            const model = terminal ? models[paneKeyOf(terminal)]?.model : undefined
            return (
              <li key={item.key} className="group relative">
                <button
                  type="button"
                  onClick={() => {
                    focusCard(item.cardKey)
                    onPick?.()
                  }}
                  className="flex w-full items-stretch gap-2 px-2 py-1.5 text-left hover:bg-muted/50"
                >
                  <span className={cn('w-1 shrink-0 rounded-full', BAR[item.level])} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-medium">
                        {terminal ? cardDisplayTitle(terminal, names) : '창'}
                      </span>
                      {model && (
                        <span className="shrink-0 text-2xs text-muted-foreground">{model}</span>
                      )}
                      <span className="ml-auto shrink-0 text-2xs text-muted-foreground">
                        {LABEL[item.level]}
                      </span>
                    </span>
                    <span className="block truncate text-2xs text-muted-foreground">
                      {item.reason}
                    </span>
                    {item.detail && (
                      <span className="line-clamp-2 text-2xs text-muted-foreground/80">
                        {item.detail}
                      </span>
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => dismiss(`${boardId}:${item.key}`)}
                  aria-label="확인함"
                  title="확인했습니다. 목록에서 뺍니다"
                  className="absolute top-1.5 right-1.5 hidden rounded p-0.5 text-muted-foreground group-hover:block hover:bg-muted"
                >
                  <Check className="size-3" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
