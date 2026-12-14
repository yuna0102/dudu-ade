import { useMemo } from 'react'
import type { TerminalAgentModel } from '../../../../shared/dudu-ade-terminal-models'
import type { GraphWindow } from './agent-graph-model'
import { AgentGraphView } from './AgentGraphView'
import { agentBucket, paneKeyOf } from './board-agent-labels'
import type { BoardLayout } from './board-layout-state'
import type { BoardTerminal } from './board-terminal-listing'
import { cardDisplayTitle } from './BoardTerminalCard'
import { useDuduAdeStore } from './dudu-ade-store'
import type { BoardTerminalMeta } from './use-board-terminals'

/** Feeds the agent graph from the board: its windows, links and live messages; leaving it goes back to the cards. */
export function BoardGraphLayer({
  board,
  terminalsByKey,
  liveKeys,
  meta,
  models,
  flows,
  onActivate,
  centerPoint
}: {
  board: BoardLayout
  terminalsByKey: Map<string, BoardTerminal>
  liveKeys: string[]
  meta: Map<string, BoardTerminalMeta>
  models: Record<string, TerminalAgentModel>
  flows: { from: string; to: string }[]
  onActivate: (key: string) => void
  centerPoint: () => { x: number; y: number }
}): React.JSX.Element {
  const windows = useMemo<GraphWindow[]>(
    () =>
      liveKeys.flatMap((key) => {
        const terminal = terminalsByKey.get(key)
        const at = board.cards[key]
        return terminal && at
          ? [
              {
                key,
                paneKey: paneKeyOf(terminal),
                label: cardDisplayTitle(terminal, board.names),
                model: models[paneKeyOf(terminal)]?.model ?? models[key]?.model ?? null,
                bucket: agentBucket(meta.get(key)?.status),
                at: { x: at.x, y: at.y }
              }
            ]
          : []
      }),
    [liveKeys, terminalsByKey, board.cards, board.names, models, meta]
  )
  const store = useDuduAdeStore.getState
  const back = (key: string): void => {
    store().setBoardView('canvas')
    setTimeout(() => onActivate(key), 0)
  }
  return (
    <AgentGraphView
      windows={windows}
      links={board.links}
      liveFlows={flows}
      integratedByDefault={board.kind === 'code'}
      onOpenWindow={back}
      onOpenFile={(filePath) => {
        const center = centerPoint()
        const key = store().addNote('code', { x: center.x - 320, y: center.y - 200 }, { filePath })
        store().setBoardView('canvas')
        setTimeout(() => store().focusCard(key), 0)
      }}
    />
  )
}
