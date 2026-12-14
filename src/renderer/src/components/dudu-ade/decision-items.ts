import type { BoardTerminal } from './board-terminal-listing'
import type { BoardRelay } from './relay'
import type { BoardTerminalMeta } from './use-board-terminals'

export type DecisionItem = {
  key: string
  /** Card to jump to. */
  cardKey: string
  level: 'high' | 'medium' | 'low'
  reason: string
}

const RANK = { high: 0, medium: 1, low: 2 }

/**
 * Windows that cannot go on without the user, most urgent first: a permission prompt or a relay proposal waits on a
 * decision, a failed or interrupted run needs a look, a finished window nobody opened yet comes last.
 */
export function decisionItems(
  terminals: readonly BoardTerminal[],
  meta: ReadonlyMap<string, BoardTerminalMeta>,
  relay: BoardRelay | undefined
): DecisionItem[] {
  const items: DecisionItem[] = []
  for (const terminal of terminals) {
    const info = meta.get(terminal.key)
    if (info?.status === 'permission') {
      items.push({
        key: `${terminal.key}:permission`,
        cardKey: terminal.key,
        level: 'high',
        reason: '허락이나 선택을 기다립니다'
      })
    } else if (info?.status === 'failed' || info?.status === 'interrupted') {
      items.push({
        key: `${terminal.key}:stopped`,
        cardKey: terminal.key,
        level: 'medium',
        reason: info.status === 'failed' ? '오류로 멈췄습니다' : '중간에 멈췄습니다'
      })
    } else if (info?.unread && info.status !== 'working') {
      items.push({
        key: `${terminal.key}:unread`,
        cardKey: terminal.key,
        level: 'low',
        reason: '끝났습니다. 결과를 확인해 주세요'
      })
    }
  }
  const conductor = relay && terminals.find((t) => t.tabId === relay.conductorTab)
  if (relay?.proposal && conductor) {
    items.push({
      key: `relay:${relay.id}:proposal`,
      cardKey: conductor.key,
      level: 'high',
      reason: `릴레이 다음 담당 확인: ${relay.proposal.map((ask) => ask.role).join(', ')}`
    })
  }
  return items.toSorted((a, b) => RANK[a.level] - RANK[b.level])
}
