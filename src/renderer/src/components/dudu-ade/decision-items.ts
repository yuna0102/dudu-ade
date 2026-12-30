import type { BoardLink } from './board-layout-state'
import { isLinkApplied } from './board-link-rule'
import type { BoardTerminal } from './board-terminal-listing'
import { doneLine } from './done-line'
import { headOf, validRelay, type BoardRelay } from './relay'
import { evidenceItems } from './relay-evidence'
import type { BoardTerminalMeta } from './use-board-terminals'

export type DecisionItem = {
  key: string
  /** Card to jump to. */
  cardKey: string
  /** A window's own ask: choices or permission, or a question it ended on. */
  kind?: 'choice' | 'question'
  level: 'high' | 'medium' | 'low'
  reason: string
  /** The window's own words: its question, or its last message. */
  detail?: string
}

const RANK = { high: 0, medium: 1, low: 2 }

/**
 * Windows that cannot go on without the user, most urgent first: a permission prompt or a relay proposal waits on a
 * decision, a failed or interrupted run needs a look, a finished window nobody opened yet comes last.
 */
export function decisionItems(
  terminals: readonly BoardTerminal[],
  meta: ReadonlyMap<string, BoardTerminalMeta>,
  relay: BoardRelay | undefined,
  links: readonly BoardLink[] = [],
  names?: Readonly<Record<string, string>>,
  extra: readonly DecisionItem[] = []
): DecisionItem[] {
  const items: DecisionItem[] = []
  for (const terminal of terminals) {
    const info = meta.get(terminal.key)
    if (info?.status === 'permission') {
      items.push({
        // By when it asked: having handled one must not hide the next.
        key: `${terminal.key}:permission:${info.since ?? ''}`,
        cardKey: terminal.key,
        kind: 'choice',
        level: 'high',
        reason: '허락이나 선택을 기다립니다',
        detail: info.note
      })
    } else if (info?.asks && info.status !== 'working' && info.status !== 'monitoring') {
      items.push({
        key: `${terminal.key}:asks:${info.since ?? ''}`,
        cardKey: terminal.key,
        kind: 'question',
        level: 'high',
        reason: '답을 기다립니다',
        detail: info.note
      })
    } else if (info?.status === 'failed' || info?.status === 'interrupted') {
      items.push({
        key: `${terminal.key}:stopped:${info.since ?? ''}`,
        cardKey: terminal.key,
        level: 'medium',
        reason: info.status === 'failed' ? '오류로 멈췄습니다' : '중간에 멈췄습니다',
        detail: info.note
      })
    } else if (info?.unread && info.status !== 'working') {
      const { done, rest } = doneLine(info.note)
      items.push({
        key: `${terminal.key}:unread:${info.since ?? ''}`,
        cardKey: terminal.key,
        level: 'low',
        reason: done ? `완료: ${done}` : '끝났습니다. 결과를 확인해 주세요',
        detail: rest
      })
    }
  }
  const valid = validRelay(relay)
  const headKey = valid && headOf(valid)?.cardKey
  if (valid?.proposal && headKey && terminals.some((t) => t.key === headKey)) {
    const role = (id: string): string => valid.nodes.find((n) => n.id === id)?.role ?? id
    items.push({
      key: `relay:${valid.id}:proposal`,
      cardKey: headKey,
      level: 'high',
      reason: `릴레이 다음 할 일 확인: ${valid.proposal.map((ask) => role(ask.node)).join(', ')}`
    })
  }
  const live = new Set(terminals.map((t) => t.key))
  for (const link of links) {
    if (link.rule?.trim() && live.has(link.from) && !isLinkApplied(link, names)) {
      items.push({
        key: `link:${link.id}`,
        cardKey: link.from,
        level: 'medium',
        reason: `연결 규칙이 바뀌었습니다. 적용해야 두 창이 압니다${link.label ? `: ${link.label}` : ''}`
      })
    }
  }
  for (const node of valid?.nodes ?? []) {
    if (node.awaitingFile && node.cardKey && live.has(node.cardKey)) {
      items.push({
        key: `relay:${node.id}:file`,
        cardKey: node.cardKey,
        level: 'medium',
        reason: `${node.role}: 창은 멈췄는데 결과 파일이 없습니다. 끝났는지 확인해 주세요`
      })
    }
  }
  items.push(...extra)
  items.push(...evidenceItems(valid?.nodes.filter((n) => !n.cardKey || live.has(n.cardKey)) ?? []))
  return items.toSorted((a, b) => RANK[a.level] - RANK[b.level])
}
