import type { TerminalTabActivityStatus } from '@/components/tab-bar/terminal-tab-activity-status'
import type { SlotAgent } from './board-templates'
import { readPersistedJson, writePersistedJsonSoon } from './dudu-ade-persistence'
import { HANDOFF_PRESETS } from './handoff'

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

/** One piece of work the conductor asks for; reuse sends it to an earlier worker's window instead of a new one. */
export type RelayAsk = {
  /** Stable id once the app holds it (proposal or step), so edits, icons and positions survive renames. */
  id?: string
  member: string
  role: string
  ask: string
  reason?: string
  pause?: boolean
  reuse?: string
}

/** A handed-out piece of work; steps with the same batch run at the same time and report together. */
export type RelayStep = RelayAsk & {
  id: string
  /** Result file, fixed when the step is handed out so renaming the role keeps the path. */
  file: string
  batch: number
  tabId?: string
  state?: 'running' | 'seen' | 'done'
}

export const MAX_PARALLEL = 4

/** A board's relay: a conductor window decides each next step by writing next.json; workers report through files. */
export type BoardRelay = {
  id: string
  goal: string
  worktreeId: string
  worktreePath: string
  fromKey: string
  where: string
  conductor: string
  conductorTab?: string
  /** Members the conductor may use. */
  members: string[]
  /** Ask the user before every step, not only the ones the conductor marks. */
  confirmEach: boolean
  steps: RelayStep[]
  /** Steps the conductor proposed that wait for the user. */
  proposal?: RelayAsk[]
  /** Flow view: node positions the user dragged, links the user added or hid, icons the user picked (by node id). */
  layout?: Record<string, { x: number; y: number }>
  links?: { add: [string, string][]; hide: [string, string][] }
  icons?: Record<string, string>
  /** mtime of next.json already acted on. */
  planMtime: number
  done?: string
}

const ROSTER_KEY = 'dudu-ade:relay-roster'
const AGENTS: readonly SlotAgent[] = ['claude', 'codex', 'antigravity']
/** Model names go on the agent's command line, so only plain name characters are kept. */
export const MODEL_NAME = /^[A-Za-z0-9._-]{0,40}$/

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
      ? 'Gemini'
      : 'Codex'
}

export const relayDir = (relay: Pick<BoardRelay, 'id'>): string => `.dudu-relay/${relay.id}`
export const nextFile = (relay: Pick<BoardRelay, 'id'>): string => `${relayDir(relay)}/next.json`
export const resultFile = (relay: Pick<BoardRelay, 'id'>, index: number, role: string): string =>
  `${relayDir(relay)}/${index + 1}-${role.replace(/[^\p{L}\p{N}]+/gu, '-')}.md`

/** The conductor's first prompt: goal, who is available, and the next.json protocol. */
export function conductorPrompt(relay: BoardRelay): string {
  const roster = relay.members.map((id) => `- ${id}: ${memberLabel(id)}, ${memberOf(id).good}`)
  return [
    `[릴레이 지휘] 목표: ${relay.goal}`,
    `대상: ${relay.where}`,
    '당신은 지휘 담당입니다. 직접 구현하지 말고, 과업을 나눠 아래 AI 중 맞는 담당에게 맡기세요. 공통 규칙은 AGENTS.md 에 있고 모든 담당이 함께 읽습니다.',
    '맡길 수 있는 AI:',
    ...roster,
    `참고 순서(바꿔도 됨): ${HANDOFF_PRESETS.map((preset) => preset.role).join(' > ')}`,
    `맡길 때: ${nextFile(relay)} 파일을 아래 JSON 하나로 덮어쓰세요.`,
    '{"member":"위 id","role":"짧은 역할 이름","ask":"구체적인 요청","reason":"이 AI를 고른 이유","pause":false,"reuse":"(선택) 같은 담당 창에 다시 맡길 때 앞 단계 role"}',
    `서로 기다릴 필요 없는 일은 {"parallel":[위 형식, ...]} 로 최대 ${MAX_PARALLEL}개를 동시에 맡기세요. 같은 파일을 고치는 일은 나누지 마세요. 모두 끝나면 한 번에 알려 드립니다.`,
    'pause 는 사용자 확인이 필요한 결정(설계 확정, 위험한 변경, 최종 승인 전)일 때 true 로 하세요.',
    '담당이 끝나면 결과 파일 경로를 알려 드립니다. 읽고 다음 일을 정하세요. 리뷰에서 문제가 나오면 reuse 로 구현 담당에게 되돌려도 됩니다.',
    `모두 끝나면 {"done":true,"summary":"결과 요약"} 을 쓰세요. ${relayDir(relay)} 폴더는 커밋하지 않습니다.`
  ].join('\n')
}

/** A worker's prompt: the goal, the conductor's ask, earlier results to read, and where to write its own. */
export function workerPrompt(relay: BoardRelay, index: number): string {
  const step = relay.steps[index]
  const earlier = relay.steps.filter((s) => s.batch < step.batch).map((s) => s.file)
  const peers = relay.steps.filter((s, at) => s.batch === step.batch && at !== index)
  return [
    `[릴레이 ${index + 1}] ${step.role} (지휘 담당이 맡김)`,
    peers.length > 0
      ? `동시에 일하는 담당: ${peers.map((s) => `${s.role}(${memberLabel(s.member)})`).join(', ')}. 맡은 범위 밖의 파일은 고치지 말고, 겹치면 결과 파일에 적어 주세요`
      : '',
    `목표: ${relay.goal}`,
    `대상: ${relay.where}`,
    earlier.length > 0 ? `앞 단계 결과: ${earlier.join(', ')} 중 필요한 것을 먼저 읽어 주세요` : '',
    `요청: ${step.ask}`,
    `끝나면: 결과를 ${step.file} 에 정리해 주세요(결정, 바꾼 파일, 남은 문제, 다른 담당에게 묻고 싶은 것). ${relayDir(relay)} 폴더는 커밋하지 않습니다`
  ]
    .filter(Boolean)
    .join('\n')
}

/** One message to the conductor once every step of a batch is done. */
export const reportPrompt = (relay: BoardRelay, batch: number): string => {
  const done = relay.steps
    .filter((step) => step.batch === batch)
    .map((step) => `${step.role}(${memberLabel(step.member)}) ${step.file}`)
  return `[릴레이] 끝난 담당: ${done.join(', ')}. 결과를 읽고 다음 일을 ${nextFile(relay)} 에 써 주세요.`
}

export const runningSteps = (relay: Pick<BoardRelay, 'steps'>): RelayStep[] =>
  relay.steps.filter((step) => step.state === 'running' || step.state === 'seen')

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

function askOf(raw: unknown, members: readonly string[]): RelayAsk | null {
  if (!raw || typeof raw !== 'object') {
    return null
  }
  const value = raw as Record<string, unknown>
  const member = text(value.member, 20)
  const role = text(value.role, 20)
  const ask = text(value.ask, 2000)
  if (!members.includes(member) || !role || !ask) {
    return null
  }
  return {
    member,
    role,
    ask,
    reason: text(value.reason, 300) || undefined,
    pause: value.pause === true,
    reuse: text(value.reuse, 20) || undefined
  }
}

/** Reads next.json written by the conductor: one step, up to MAX_PARALLEL at once, or done. Only allowed members pass. */
export function parseNext(
  content: string,
  members: readonly string[]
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
  const asks = list.map((item) => askOf(item, members))
  return asks.every((ask) => ask !== null) ? (asks as RelayAsk[]) : null
}

const BUSY: ReadonlySet<TerminalTabActivityStatus> = new Set([
  'working',
  'permission',
  'monitoring'
])

/** A running step's window was seen working, then went quiet: it is done. */
export function relayTick(
  step: Pick<RelayStep, 'state'>,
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
