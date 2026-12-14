import { Bell } from 'lucide-react'
import { cn } from '@/lib/utils'
import { paneKeyOf } from './board-agent-labels'
import { useBoardLive } from './board-live'
import { cardDisplayTitle } from './BoardTerminalCard'
import { decisionItems } from './decision-items'
import { useDuduAdeStore } from './dudu-ade-store'

const BAR = { high: 'bg-red-400', medium: 'bg-amber-400', low: 'bg-muted-foreground/50' }
const LABEL = { high: '결정 필요', medium: '확인 필요', low: '끝남' }

/** Card: windows waiting on the user, most urgent first, like notifications; a row jumps to its window. */
export function DecisionsBody(): React.JSX.Element {
  const { terminals, meta } = useBoardLive()
  const relay = useDuduAdeStore((s) => s.board.relay)
  const names = useDuduAdeStore((s) => s.board.names)
  const models = useDuduAdeStore((s) => s.terminalModels)
  const focusCard = useDuduAdeStore((s) => s.focusCard)
  const items = decisionItems(terminals, meta, relay)
  const byKey = new Map(terminals.map((terminal) => [terminal.key, terminal]))
  const urgent = items.filter((item) => item.level === 'high').length

  return (
    <div className="flex h-full min-h-0 flex-col text-xs">
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-2 py-1.5">
        <Bell className={cn('size-3.5', urgent > 0 ? 'text-red-400' : 'text-muted-foreground')} />
        <span
          className={cn(
            'rounded-full px-1.5 text-2xs',
            urgent > 0 ? 'bg-red-400/20 text-red-300' : 'bg-muted'
          )}
        >
          {items.length}
        </span>
        <span className="text-2xs text-muted-foreground">급한 순서, 누르면 그 창으로 이동</span>
      </div>
      {items.length === 0 ? (
        <div className="p-3 text-muted-foreground">지금 나를 기다리는 창이 없습니다</div>
      ) : (
        <ul className="min-h-0 flex-1 overflow-auto scrollbar-sleek">
          {items.map((item) => {
            const terminal = byKey.get(item.cardKey)
            const model = terminal ? models[paneKeyOf(terminal)]?.model : undefined
            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => focusCard(item.cardKey)}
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
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
