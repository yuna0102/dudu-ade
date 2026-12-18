import { createContext, useContext } from 'react'
import { Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { BoardLink } from './board-layout-state'
import type { BoardTerminal } from './board-terminal-listing'
import { useDuduAdeStore } from './dudu-ade-store'
import { validRelay } from './relay'
import { RelayPanel } from './RelayBar'
import type { BoardTerminalMeta } from './use-board-terminals'

export type RelayCardDeps = {
  terminals: BoardTerminal[]
  meta: Map<string, BoardTerminalMeta>
  applyLink: (link: BoardLink) => void
  onHighlight: (cardKey: string | null) => void
}

/** The board's live terminals for the relay card; note cards are rendered deep in the board and do not get them as props. */
export const RelayCardContext = createContext<RelayCardDeps | null>(null)

/** The relay card's body: the relay panel when one runs, otherwise a button to start one. */
export function RelayCardBody(): React.JSX.Element | null {
  const deps = useContext(RelayCardContext)
  const relay = validRelay(useDuduAdeStore((s) => s.board.relay))
  if (!deps) {
    return null
  }
  if (relay) {
    return <RelayPanel r={relay} {...deps} />
  }
  const start = deps.terminals[0]
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-xs text-muted-foreground">
      <Workflow className="size-6 text-primary" />
      <p>보드의 터미널을 노드로 묶어 프로세스를 만듭니다. 헤드 터미널이 일을 나눠 맡깁니다.</p>
      <Button
        size="xs"
        disabled={!start}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => start && useDuduAdeStore.getState().setRelayFrom(start.key)}
      >
        릴레이 시작
      </Button>
    </div>
  )
}
