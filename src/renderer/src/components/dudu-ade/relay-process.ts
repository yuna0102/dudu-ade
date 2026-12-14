import type { TerminalTabActivityStatus } from '@/components/tab-bar/terminal-tab-activity-status'
import type { BoardLink } from './board-layout-state'
import type { BoardRelay, RelayNode, RelayRelation } from './relay'

type Relation = Pick<BoardLink, 'label' | 'rule' | 'twoWay' | 'trigger'>

/** The relation a new line gets from the two nodes' roles, so every line means something before the user edits it. */
export function autoRelation(from: RelayNode | undefined, to: RelayNode | undefined): Relation {
  const a = from?.role ?? ''
  const b = to?.role ?? ''
  if (from?.conductor) {
    return {
      label: '지시',
      rule: `헤드가 목표를 나눠 ${b} 노드에 할 일을 보낸다. 끝나면 헤드에 보고한다`,
      twoWay: true,
      trigger: 'manual'
    }
  }
  if (/QA|점검/.test(a) && /구현|개발/.test(b)) {
    return {
      label: '권장 목록 반영',
      rule: 'QA 가 돌려준 권장 목록을 개발 창이 반영한다. 반영하지 않는 항목은 이유를 적는다',
      twoWay: false,
      trigger: 'on-finish'
    }
  }
  if (/구현|개발/.test(a) && /QA|점검/.test(b)) {
    return {
      label: '점검 요청',
      rule: '구현이 끝나면 QA 가 예외 케이스, 안정성, 보안을 점검해 권장 목록을 돌려준다',
      twoWay: false,
      trigger: 'on-finish'
    }
  }
  if (/검수|리뷰/.test(b)) {
    return {
      label: 'PR 전 검수',
      rule: `${a} 결과가 끝나면 ${b} 가 받아 PR 전 검수를 한다`,
      twoWay: false,
      trigger: 'on-finish'
    }
  }
  return {
    label: '결과 넘김',
    rule: `${a} 가 끝나면 결과 파일을 ${b} 가 읽고 이어 간다`,
    twoWay: false,
    trigger: 'on-finish'
  }
}

const same = (x: [string, string], a: string, b: string): boolean => x[0] === a && x[1] === b

export const nodeOfCard = (relay: Pick<BoardRelay, 'nodes'>, key: string): RelayNode | undefined =>
  relay.nodes.find((node) => node.cardKey === key)

/** The board link that carries a line's relation: the arrow between the two nodes' terminals. */
export function linkOf(
  relay: Pick<BoardRelay, 'nodes'>,
  links: readonly BoardLink[],
  [a, b]: [string, string]
): BoardLink | undefined {
  const from = relay.nodes.find((n) => n.id === a)?.cardKey
  const to = relay.nodes.find((n) => n.id === b)?.cardKey
  return from && to ? links.find((link) => link.from === from && link.to === to) : undefined
}

/**
 * Lines between nodes: the ones the user drew in the flow, plus every board link between two nodes' terminals, so
 * an arrow drawn on the board shows up in the flow and the other way round.
 */
export function relayEdges(
  relay: Pick<BoardRelay, 'nodes' | 'edges'>,
  links: readonly BoardLink[]
): [string, string][] {
  const out: [string, string][] = []
  const add = (a: string, b: string): void => {
    if (a !== b && !out.some((e) => same(e, a, b))) {
      out.push([a, b])
    }
  }
  const ids = new Set(relay.nodes.map((n) => n.id))
  for (const [a, b] of relay.edges) {
    if (ids.has(a) && ids.has(b)) {
      add(a, b)
    }
  }
  for (const link of links) {
    const a = nodeOfCard(relay, link.from)
    const b = nodeOfCard(relay, link.to)
    if (a && b) {
      add(a.id, b.id)
    }
  }
  return out
}

/** Each line's relation: the board link's when one carries a rule, otherwise the automatic one. */
export function relayRelations(
  relay: Pick<BoardRelay, 'nodes' | 'edges'>,
  links: readonly BoardLink[]
): (RelayRelation & { auto: boolean; link?: BoardLink })[] {
  return relayEdges(relay, links).map(([from, to]) => {
    const link = linkOf(relay, links, [from, to])
    const auto = autoRelation(
      relay.nodes.find((n) => n.id === from),
      relay.nodes.find((n) => n.id === to)
    )
    const own = !!link?.rule?.trim()
    return {
      from,
      to,
      link,
      auto: !own,
      label: link?.label?.trim() || auto.label || '연결',
      rule: own ? link!.rule!.trim() : (auto.rule ?? ''),
      twoWay: own ? !!link!.twoWay : !!auto.twoWay
    }
  })
}

/** One line on the node card: what it is doing now, from its state and window. */
export function statusLine(
  node: Pick<RelayNode, 'state' | 'cardKey' | 'pendingTab' | 'ask' | 'awaitingFile' | 'limited'>,
  status: TerminalTabActivityStatus | undefined
): string {
  if (!node.cardKey) {
    return node.pendingTab ? '새 터미널을 여는 중' : '터미널을 고르거나 새로 여세요'
  }
  if (node.state === 'waiting') {
    return '확인 기다리는 중'
  }
  if (status === 'permission') {
    return '권한 확인을 기다립니다'
  }
  if (node.limited) {
    return '사용 한도에 걸려 풀리기를 기다립니다'
  }
  if (node.awaitingFile) {
    return '결과 파일을 기다립니다'
  }
  if (node.state === 'running' || node.state === 'seen') {
    return `진행 중: ${node.ask ?? ''}`
  }
  if (node.state === 'done') {
    return `완료: ${node.ask ?? ''}`
  }
  return status === 'working' ? '작업 중' : '대기: 다음 지시를 기다립니다'
}

/** Columns by distance from the head along the lines, so the process reads left to right. */
export function columnsOf(
  relay: Pick<BoardRelay, 'nodes'>,
  edges: readonly [string, string][]
): RelayNode[][] {
  const depth = new Map<string, number>()
  const head = relay.nodes.find((n) => n.conductor)
  const queue = head ? [head.id] : []
  if (head) {
    depth.set(head.id, 0)
  }
  while (queue.length > 0) {
    const id = queue.shift()!
    for (const [a, b] of edges) {
      if (a === id && !depth.has(b)) {
        depth.set(b, depth.get(id)! + 1)
        queue.push(b)
      }
    }
  }
  const columns: RelayNode[][] = []
  for (const node of relay.nodes) {
    const at = depth.get(node.id) ?? (node.conductor ? 0 : 1)
    ;(columns[at] ??= []).push(node)
  }
  return columns.filter(Boolean)
}

const BUSY: ReadonlySet<TerminalTabActivityStatus> = new Set([
  'working',
  'permission',
  'monitoring'
])

/** A running node's window was seen working, then went quiet: it is done. */
export function relayTick(
  step: Pick<RelayNode, 'state'>,
  status: TerminalTabActivityStatus | undefined
): 'seen' | 'done' | null {
  if (step.state === 'running') {
    return status === 'working' ? 'seen' : null
  }
  if (step.state === 'seen') {
    return status && BUSY.has(status) ? null : 'done'
  }
  return null
}
