import type { AgentActivity } from '../../../../shared/dudu-ade-code-board'
import type { SlotAgent } from './board-templates'

/** The relay stages a window can be handed: each brings the agent, model and effort that suits it. */
export type HandoffTask = 'plan' | 'research' | 'implement' | 'review' | 'approve'

export type HandoffPreset = {
  id: HandoffTask
  label: string
  /** Name of a new window opened for this stage. */
  role: string
  detail: string
  agent: SlotAgent
  /** Claude Code model flag; other agents start on their own default. */
  model: string
  effort: 'medium' | 'high' | 'xhigh'
  ask: string
}

export const HANDOFF_PRESETS: HandoffPreset[] = [
  {
    id: 'plan',
    label: '설계와 태스크 분해',
    role: '설계',
    detail: '구조 결정, 워크트리별 하위 작업, 인터페이스와 수용 기준',
    agent: 'claude',
    model: 'fable',
    effort: 'high',
    ask: '전체 구조를 정하고 워크트리 단위 하위 작업, 인터페이스 계약, 수용 기준을 정리해 주세요'
  },
  {
    id: 'research',
    label: '탐색과 맥락 압축',
    role: '탐색',
    detail: '의존성과 호출 흐름 추적, 구현에 바로 쓸 요약',
    agent: 'antigravity',
    model: '',
    effort: 'high',
    ask: '관련 코드의 의존성과 호출 흐름, 문서와 실제 동작이 다른 곳을 찾아 구현에 바로 쓸 파일 맵으로 요약해 주세요'
  },
  {
    id: 'implement',
    label: '핵심 기능 구현',
    role: '구현',
    detail: '코드와 테스트 작성, 1차 자가 검증',
    agent: 'claude',
    model: 'opus',
    effort: 'high',
    ask: '위 내용을 바탕으로 코드와 단위, 통합 테스트를 작성하고 1차 검증까지 해 주세요'
  },
  {
    id: 'review',
    label: '교차 리뷰와 보안 QA',
    role: '리뷰 QA',
    detail: '파일 간 버그, 회귀 테스트, 보안 취약점 점검',
    agent: 'antigravity',
    model: '',
    effort: 'xhigh',
    ask: '파일 사이 버그, 회귀 테스트, 보안 취약점을 점검하고 권장 조치 목록을 돌려주세요'
  },
  {
    id: 'approve',
    label: '최종 승인',
    role: '최종 승인',
    detail: '구조 규칙과 체크리스트 준수 확인',
    agent: 'claude',
    model: 'opus',
    effort: 'high',
    ask: '구조 규칙과 체크리스트를 지켰는지 확인하고 승인 여부와 남은 문제를 알려 주세요'
  }
]

export const presetOf = (task: HandoffTask): HandoffPreset =>
  HANDOFF_PRESETS.find((preset) => preset.id === task) ?? HANDOFF_PRESETS[0]

/** The handoff in the desk's five-line form, filled from what the sending window changed lately. */
export function handoffText(args: {
  fromName: string
  toName: string
  task: HandoffTask
  activity: readonly AgentActivity[]
}): string {
  const where = args.activity.find((entry) => !entry.subagent) ?? args.activity[0]
  const files = [
    ...new Set(
      args.activity
        .flatMap((entry) => entry.files)
        .toSorted((a, b) => b.at - a.at)
        .map((file) => file.path)
    )
  ].slice(0, 6)
  return [
    `[넘김] ${args.fromName} -> ${args.toName}`,
    `대상: ${where ? `${where.repoName}, ${where.branch}` : '확인 필요'}`,
    `한 일: ${files.length > 0 ? `최근 고친 파일 ${files.join(', ')}` : '(직접 적어 주세요)'}`,
    `요청: ${presetOf(args.task).ask}`,
    '판단 필요: 없음',
    '다음 단계: 받는 쪽이 위 요청을 진행'
  ].join('\n')
}
