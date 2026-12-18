import type { SlotAgent } from './board-templates'
import { readPersistedJson, writePersistedJsonSoon } from './dudu-ade-persistence'
import { EVIDENCE_FORMAT, type Evidence } from './relay-evidence'

/** One AI the conductor may hand work to, with what it is good at. */
export type RelayMember = {
  id: string
  agent: SlotAgent
  model: string
  good: string
  label?: string
}

export const RELAY_ROSTER: RelayMember[] = [
  { id: 'fable', agent: 'claude', model: 'fable', good: '설계, 태스크 분해, 큰 결정' },
  { id: 'opus', agent: 'claude', model: 'opus', good: '핵심 기능 구현, 최종 승인' },
  { id: 'sonnet', agent: 'claude', model: 'sonnet', good: '일반 수정, 문서' },
  { id: 'haiku', agent: 'claude', model: 'haiku', good: '단순 반복, 빠른 확인' },
  {
    id: 'gemini',
    agent: 'antigravity',
    model: '',
    good: '긴 코드 탐색과 맥락 압축, 교차 리뷰와 보안 QA'
  },
  { id: 'codex', agent: 'codex', model: '', good: '두 번째 구현 의견, 테스트 작성' }
]

/** One piece of work the head hands to a node; the node's terminal gets it as a prompt. */
export type RelayAsk = {
  /** Stable id once the app holds it, so the user's edits stick to the right row. */
  id?: string
  node: string
  ask: string
  reason?: string
  pause?: boolean
}

export type NodeState = 'running' | 'seen' | 'done' | 'waiting'

/** A node of the process: one terminal on the board. The head node is the conductor. */
export type RelayNode = {
  id: string
  role: string
  /** What this node takes on; the head reads it when splitting work. */
  scope?: string
  /** Board card key of the terminal this node is; empty until one is picked or opened. */
  cardKey?: string
  /** A window opened for this node that has not shown up on the board yet. */
  pendingTab?: string
  /** The AI a new window for this node starts with. */
  member: string
  conductor?: boolean
  state?: NodeState
  /** The last ask and where its result goes. */
  ask?: string
  file?: string
  batch?: number
  /** The window went quiet but its result file is not there yet; done once the file shows up. */
  awaitingFile?: boolean
  /** Its AI hit the usage limit while working; it is told to go on once the limit lifts. */
  limited?: boolean
  /** When its ask was last sent; a window gets a minute to start before it counts as stuck. */
  sentAt?: number
  /** Read from its result file once done: files, reason, tests, risk, what needs a person. */
  evidence?: Evidence
}

export const MAX_PARALLEL = 4

/**
 * A board's relay: a process of nodes bound to the board's terminals. The head terminal splits a goal by writing
 * next.json, whether the user pressed run or talked to the head directly; the app hands each ask to its terminal.
 */
export type BoardRelay = {
  id: string
  /** The current goal; empty until the first run or until the head is told one in its terminal. */
  goal: string
  worktreeId: string
  worktreePath: string
  where: string
  nodes: RelayNode[]
  /** Lines between nodes the user kept; the relation itself lives in the board link between the two terminals. */
  edges: [string, string][]
  /** Ask the user before every hand-out, not only the ones the head marks. */
  confirmEach: boolean
  proposal?: RelayAsk[]
  layout?: Record<string, { x: number; y: number }>
  icons?: Record<string, string>
  pinnedTools?: ('github' | 'figma' | 'chrome' | 'linear')[]
  /** Which node a pinned tool hangs from. */
  toolFrom?: Partial<Record<'github' | 'figma' | 'chrome' | 'linear', string>>
  /** mtime of next.json already acted on. */
  planMtime: number
  /** Last batch number handed out. */
  batch: number
  /** What the head was last told about the process; a change asks to tell it again. */
  told?: string
  /** Hand-outs wait for the user while this many review items sit in the inbox (0 = no limit). */
  reviewLimit?: number
  done?: string
}

/** A relay saved before nodes existed has no process to show; it starts over. */
export const validRelay = (relay: BoardRelay | undefined): BoardRelay | undefined =>
  relay && Array.isArray(relay.nodes) && Array.isArray(relay.edges) ? relay : undefined

export const headOf = (relay: Pick<BoardRelay, 'nodes'>): RelayNode | undefined =>
  relay.nodes.find((node) => node.conductor)

const ROSTER_KEY = 'dudu-ade:relay-roster'
const AGENTS: readonly SlotAgent[] = ['claude', 'codex', 'antigravity']
/** Model names go on the agent's command line, so only plain name characters are kept. */
export const MODEL_NAME = /^[A-Za-z0-9._:/-]{0,60}$/

const isMember = (value: unknown): value is RelayMember => {
  const m = value as Partial<RelayMember> | null
  return (
    !!m &&
    typeof m.id === 'string' &&
    /^[a-z0-9-]{1,20}$/.test(m.id) &&
    AGENTS.includes(m.agent as SlotAgent) &&
    typeof m.model === 'string' &&
    MODEL_NAME.test(m.model) &&
    typeof m.good === 'string' &&
    (m.label === undefined || typeof m.label === 'string')
  )
}

/** The AI list the user edited, or the default one. */
export function relayRoster(): RelayMember[] {
  const saved = readPersistedJson<unknown>(ROSTER_KEY, null, Array.isArray)
  const list = Array.isArray(saved) ? saved.filter(isMember) : []
  return list.length > 0 ? list : RELAY_ROSTER
}

export const saveRelayRoster = (list: RelayMember[]): void =>
  writePersistedJsonSoon(ROSTER_KEY, list.filter(isMember), 0)

export const memberOf = (id: string): RelayMember =>
  relayRoster().find((member) => member.id === id) ??
  RELAY_ROSTER.find((member) => member.id === id) ?? { id, agent: 'claude', model: '', good: '' }

export const memberLabel = (id: string): string => {
  const member = memberOf(id)
  if (member.label?.trim()) {
    return member.label.trim()
  }
  return member.agent === 'claude'
    ? `Claude ${member.model || '기본'}`
    : member.agent === 'antigravity'
      ? member.model
        ? `Gemini ${member.model}`
        : 'Gemini'
      : member.model
        ? `Codex ${member.model}`
        : 'Codex'
}

export const relayDir = (relay: Pick<BoardRelay, 'id'>): string => `.dudu-relay/${relay.id}`
export const nextFile = (relay: Pick<BoardRelay, 'id'>): string => `${relayDir(relay)}/next.json`
export const resultFile = (relay: Pick<BoardRelay, 'id'>, batch: number, role: string): string =>
  `${relayDir(relay)}/${batch}-${role.replace(/[^\p{L}\p{N}]+/gu, '-')}.md`

/** A relation between two nodes as the head and the workers read it. */
export type RelayRelation = {
  from: string
  to: string
  label: string
  rule: string
  twoWay: boolean
}

const relationLine = (relay: BoardRelay, r: RelayRelation): string => {
  const role = (id: string): string => relay.nodes.find((n) => n.id === id)?.role ?? id
  return `- ${role(r.from)} ${r.twoWay ? '<->' : '->'} ${role(r.to)} (${r.label}): ${r.rule}`
}

/**
 * What the head knows about the process: its nodes, their terminals and the relations, plus the next.json protocol.
 * Sent when the process is made or changed, and again with every goal.
 */
export function processPrompt(
  relay: BoardRelay,
  windowOf: (node: RelayNode) => string,
  relations: readonly RelayRelation[]
): string {
  const workers = relay.nodes.filter((node) => !node.conductor)
  return [
    '[릴레이 프로세스] 당신은 이 보드의 지휘(헤드) 터미널입니다. 직접 구현하지 말고, 목표를 나눠 아래 노드에 맡기세요. 공통 규칙은 AGENTS.md 에 있습니다.',
    `대상: ${relay.where}`,
    '노드(각 노드는 보드에 열린 터미널 하나):',
    ...workers.map(
      (node) =>
        `- ${node.id}: ${node.role}, ${windowOf(node)}${node.scope ? `. 맡는 범위: ${node.scope}` : ''}`
    ),
    relations.length > 0 ? '연결 관계:' : '',
    ...relations.map((r) => relationLine(relay, r)),
    `맡길 때: ${nextFile(relay)} 파일을 아래 JSON 하나로 덮어쓰세요.`,
    '{"node":"위 노드 id","ask":"구체적인 요청","reason":"이 노드에 맡기는 이유","pause":false}',
    `서로 기다릴 필요 없는 일은 {"parallel":[위 형식, ...]} 로 최대 ${MAX_PARALLEL}개를 동시에 맡기세요. 같은 파일을 고치는 일은 나누지 마세요. 모두 끝나면 한 번에 알려 드립니다.`,
    'pause 는 사용자 확인이 필요한 결정(설계 확정, 위험한 변경, 최종 승인 전)일 때 true 로 하세요.',
    '사용자가 이 창에서 상의하다가 "시작해줘" 라고 하면, 상의한 내용을 목표로 삼아 위 방식으로 맡기세요. 그 전에는 next.json 을 쓰지 마세요.',
    `모두 끝나면 {"done":true,"summary":"결과 요약"} 을 쓰세요. 서로 다른 AI(Claude, Antigravity, Codex) 노드라도 같은 next.json 과 결과 파일 규칙으로 협업합니다. ${relayDir(relay)} 폴더는 커밋하지 않습니다.`
  ]
    .filter(Boolean)
    .join('\n')
}

export const goalPrompt = (goal: string): string =>
  `[릴레이 실행] 목표: ${goal}\n위 프로세스대로 나눠 next.json 에 써 주세요.`

/** A worker's prompt: its part, the goal, earlier results to read, the relations it is in, and where to write. */
export function workerPrompt(
  relay: BoardRelay,
  node: RelayNode,
  relations: readonly RelayRelation[]
): string {
  const earlier = relay.nodes
    .filter((n) => n.file && n.batch !== undefined && n.batch < (node.batch ?? 0))
    .map((n) => n.file)
  const peers = relay.nodes.filter(
    (n) => n.id !== node.id && n.batch === node.batch && n.state && n.state !== 'done'
  )
  const mine = relations.filter((r) => r.from === node.id || r.to === node.id)
  return [
    `[릴레이] ${node.role} (헤드가 맡김)`,
    relay.goal ? `목표: ${relay.goal}` : '',
    node.scope ? `맡는 범위: ${node.scope}` : '',
    peers.length > 0
      ? `동시에 일하는 노드: ${peers.map((n) => n.role).join(', ')}. 맡은 범위 밖의 파일은 고치지 말고, 겹치면 결과 파일에 적어 주세요`
      : '',
    earlier.length > 0 ? `앞 단계 결과: ${earlier.join(', ')} 중 필요한 것을 먼저 읽어 주세요` : '',
    mine.length > 0 ? '연결 규칙:' : '',
    ...mine.map((r) => relationLine(relay, r)),
    `요청: ${node.ask ?? ''}`,
    `끝나면: 결과를 ${node.file} 에 아래 형식으로 정리해 주세요. ${relayDir(relay)} 폴더는 커밋하지 않습니다`,
    EVIDENCE_FORMAT
  ]
    .filter(Boolean)
    .join('\n')
}

/** One message to the head once every node of a batch is done. */
export const reportPrompt = (relay: BoardRelay, batch: number): string => {
  const done = relay.nodes
    .filter((node) => node.batch === batch && node.file)
    .map((node) => `${node.role} ${node.file}`)
  return `[릴레이] 끝난 노드: ${done.join(', ')}. 결과를 읽고 다음 일을 ${nextFile(relay)} 에 써 주세요.`
}

export const runningNodes = (relay: Pick<BoardRelay, 'nodes'>): RelayNode[] =>
  relay.nodes.filter((node) => node.state === 'running' || node.state === 'seen')

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

function askOf(raw: unknown, nodes: readonly string[]): RelayAsk | null {
  if (!raw || typeof raw !== 'object') {
    return null
  }
  const value = raw as Record<string, unknown>
  const node = text(value.node, 40)
  const ask = text(value.ask, 2000)
  if (!nodes.includes(node) || !ask) {
    return null
  }
  return { node, ask, reason: text(value.reason, 300) || undefined, pause: value.pause === true }
}

/** Reads next.json written by the head: one ask, up to MAX_PARALLEL at once, or done. Only the process's worker nodes pass. */
export function parseNext(
  content: string,
  nodes: readonly string[]
): RelayAsk[] | { done: string } | null {
  let raw: unknown
  try {
    raw = JSON.parse(content)
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'object') {
    return null
  }
  const value = raw as Record<string, unknown>
  if (value.done === true) {
    return { done: text(value.summary, 600) || '완료' }
  }
  const list = Array.isArray(value.parallel) ? value.parallel : [raw]
  if (list.length === 0 || list.length > MAX_PARALLEL) {
    return null
  }
  const asks = list.map((item) => askOf(item, nodes))
  const unique = new Set(asks.map((ask) => ask?.node)).size === asks.length
  return unique && asks.every((ask) => ask !== null) ? (asks as RelayAsk[]) : null
}
