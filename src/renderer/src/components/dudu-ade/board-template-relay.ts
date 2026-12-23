import { newBoardId } from './board-layout-state'
import type { BoardKind, SlotAgent, TemplatePlan, TemplateSlot } from './board-templates'
import type { BoardRelay } from './relay'

const HEAD_PROMPT =
  '이 보드의 릴레이 헤드(지휘)입니다. 곧 프로세스 안내가 옵니다. 직접 구현하지 말고, 목표를 받거나 상의 끝에 "시작해줘" 라고 하면 안내대로 노드에 나눠 맡겨 주세요.'

type ExtraSlot = { role: string; key?: string; agent: SlotAgent; prompt: string }

/** A template's default process: extra windows it adds, what each role takes on, and the lines between roles. */
type RelaySpec = {
  extra: ExtraSlot[]
  scope: Record<string, string>
  edges: [string, string][]
}

export const TEMPLATE_RELAY: Partial<Record<BoardKind, RelaySpec>> = {
  code: {
    extra: [{ role: '지휘', key: '헤드', agent: 'claude', prompt: HEAD_PROMPT }],
    scope: {
      구현: '화면과 로직 구현, 1차 자가 검증, 테스트 창의 권장 조치 반영',
      테스트: '검증자: 맥락 없이 결과만 읽고 예외, 안정성, 보안을 점검. 코드는 고치지 않고 권장 조치만 돌려줌',
      '코드 리뷰': 'PR 전 검수와 줄일 코드. 테스트가 요구한 조치는 줄이지 않음'
    },
    edges: [
      ['헤드', '구현'],
      ['헤드', '테스트'],
      ['테스트', '구현'],
      ['구현', '코드 리뷰'],
      ['테스트', '코드 리뷰']
    ]
  },
  design: {
    extra: [
      { role: '지휘', key: '헤드', agent: 'claude', prompt: HEAD_PROMPT },
      {
        role: '리서치',
        agent: 'antigravity',
        prompt: '경쟁 서비스 화면과 리뷰 같은 공개 자료만 조사해 요약합니다.'
      },
      {
        role: 'UX 시안',
        agent: 'claude',
        prompt:
          '기획과 리서치를 받아 시안을 코드로 만들어 localhost 에서 보여 줍니다. 커밋하지 않습니다.'
      }
    ],
    scope: {
      '기획 창': '핵심 가설, 화면 흐름, 측정 지표, 열린 결정',
      리서치: '경쟁 서비스 화면과 리뷰 요약(공개 자료만)',
      'UX 시안': 'localhost 시안. 커밋하지 않고 사용자 확인을 받음'
    },
    edges: [
      ['헤드', '기획 창'],
      ['헤드', '리서치'],
      ['기획 창', 'UX 시안'],
      ['리서치', 'UX 시안']
    ]
  },
  decision: {
    extra: [
      { role: '지휘', key: '헤드', agent: 'claude', prompt: HEAD_PROMPT },
      {
        role: '법률 검토',
        agent: 'claude',
        prompt: '계약, 정책, 리스크 조항을 검토합니다. 민감한 원문은 이 창에서만 다룹니다.'
      },
      {
        role: '시장 조사',
        agent: 'antigravity',
        prompt: '공개된 가격, 경쟁사 조건 같은 공개 자료만 조사합니다.'
      },
      {
        role: '현장 영향',
        agent: 'claude',
        prompt: '이 결정이 운영 인력, 장비, 일정에 주는 영향을 정리합니다.'
      },
      {
        role: '전략 정리',
        agent: 'claude',
        prompt: '검토와 조사 결과를 합쳐 선택지, 추천, 결정이 필요한 것을 정리합니다.'
      }
    ],
    scope: {
      '법률 검토': '책임, 해지, 데이터 보관 조항. 민감한 원문은 Claude 창에만',
      '시장 조사': '공개 가격표와 경쟁사 조건. 원문 계약서는 받지 않음',
      '현장 영향': '운영 인력, 장비, 일정 영향',
      '전략 정리': '선택지와 추천, 대표 결정이 필요한 것'
    },
    edges: [
      ['헤드', '법률 검토'],
      ['헤드', '시장 조사'],
      ['헤드', '현장 영향'],
      ['법률 검토', '전략 정리'],
      ['시장 조사', '전략 정리'],
      ['현장 영향', '전략 정리']
    ]
  },
  pipeline: {
    extra: [{ role: '지휘', key: '헤드', agent: 'claude', prompt: HEAD_PROMPT }],
    scope: {
      계획: '목표, 이유, 완료 기준을 담은 작업 브리프',
      실행: '브리프 범위 안의 작업만',
      '교차 검토': '맥락 없이 읽고 빠진 위험과 반대 근거만. 고치지 않음'
    },
    edges: [
      ['헤드', '계획'],
      ['계획', '실행'],
      ['실행', '교차 검토']
    ]
  }
}

export const RELAY_AREA = '릴레이 터미널'
const SLOT_W = 660
const SLOT_H = 420

/** Adds the template's extra relay windows in their own area at the right, two per row. */
export function withRelaySlots(kind: BoardKind, base: TemplatePlan): TemplatePlan {
  const spec = TEMPLATE_RELAY[kind]
  if (!spec || spec.extra.length === 0) {
    return base
  }
  const keyed = (slot: TemplateSlot): TemplateSlot => {
    const key = slot.key ?? slot.role
    return { ...slot, key, scope: slot.scope ?? spec.scope[key] }
  }
  const x = Math.max(0, ...base.areas.map((area) => area.x + area.w)) + 80
  const area = base.areas.length
  const rows = Math.ceil(spec.extra.length / 2)
  const slots: TemplateSlot[] = spec.extra.map((slot, index) => ({
    ...slot,
    key: slot.key ?? slot.role,
    area,
    at: {
      x: x + 20 + (index % 2) * (SLOT_W + 20),
      y: 50 + Math.floor(index / 2) * (SLOT_H + 20),
      w: SLOT_W,
      h: SLOT_H
    }
  }))
  return {
    ...base,
    areas: [
      ...base.areas,
      { name: RELAY_AREA, x, y: 0, w: SLOT_W * 2 + 60, h: 60 + rows * (SLOT_H + 20) }
    ],
    slots: [...(base.slots ?? []), ...slots].map(keyed)
  }
}

const MEMBER: Record<SlotAgent, string> = {
  claude: 'opus',
  antigravity: 'gemini',
  codex: 'codex',
  grok: 'opus'
}

/** One filled window place: a board terminal already there, a window being opened, or nothing. */
export type FilledSlot = { key?: string; tabId?: string; model?: string; agent?: SlotAgent }

/**
 * The board's default relay from its filled window places. The workspace path is set once the head terminal shows
 * up on the board, and the head is told the process then.
 */
export function templateRelay(
  kind: BoardKind,
  slots: readonly TemplateSlot[],
  filled: readonly FilledSlot[],
  worktreeId: string
): BoardRelay | undefined {
  const spec = TEMPLATE_RELAY[kind]
  const keyOf = (slot: TemplateSlot): string => slot.key ?? slot.role
  if (!spec || !slots.some((slot) => keyOf(slot) === '헤드')) {
    return undefined
  }
  const nodes = slots.map((slot, index) => {
    // The window that was really opened decides, not the template's suggestion.
    const agent = filled[index]?.agent ?? slot.agent
    return {
      id: `n${index}${newBoardId()
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 4)}`,
      role: slot.role,
      scope: slot.scope ?? spec.scope[keyOf(slot)],
      cardKey: filled[index]?.key,
      pendingTab: filled[index]?.tabId,
      member: agent === 'claude' && filled[index]?.model ? filled[index]!.model! : MEMBER[agent],
      conductor: keyOf(slot) === '헤드' || undefined
    }
  })
  const idOf = (key: string): string | undefined =>
    nodes[slots.findIndex((s) => keyOf(s) === key)]?.id
  return {
    id: newBoardId()
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 10),
    goal: '',
    worktreeId,
    worktreePath: '',
    where: '확인 필요',
    nodes,
    edges: spec.edges.flatMap(([a, b]): [string, string][] => {
      const from = idOf(a)
      const to = idOf(b)
      return from && to ? [[from, to]] : []
    }),
    confirmEach: false,
    planMtime: 0,
    batch: 0
  }
}

/** Desk windows that usually fill a role, so a new board reuses them before opening new terminals. */
const ROLE_ALIASES: Record<string, string[]> = {
  헤드: ['지휘', '헤드'],
  구현: ['APP_dev', '구현'],
  테스트: ['QA', '테스트'],
  '코드 리뷰': ['Code_review', '코드 리뷰'],
  '기획 창': ['Strategy', '기획'],
  리서치: ['리서치'],
  'UX 시안': ['UX 시안'],
  '법률 검토': ['Law', '법률'],
  '시장 조사': ['리서치', '시장'],
  '현장 영향': ['Operation', '운영'],
  '전략 정리': ['Strategy', '전략']
}

/** Whether an open window fits a place: its name is the role, or a desk window known to do that role. */
export function fitsSlot(windowName: string, slot: Pick<TemplateSlot, 'role' | 'key'>): boolean {
  const name = windowName.toLowerCase()
  const names = [slot.role, ...(ROLE_ALIASES[slot.key ?? slot.role] ?? [])].map((n) =>
    n.toLowerCase()
  )
  return names.some((n) => name === n || name.startsWith(`${n} `) || name.startsWith(`${n}(`))
}
