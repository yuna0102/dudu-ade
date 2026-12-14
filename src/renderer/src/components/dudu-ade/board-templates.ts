import { plan } from './board-template-presets'
import { TEMPLATE_SLOTS } from './board-template-slots'
import { withRelaySlots } from './board-template-relay'
import {
  CATEGORY_COLORS,
  NOTE_KEY_PREFIX,
  emptyBoardLayout,
  newBoardId,
  type BoardCardGeometry,
  type BoardCategory,
  type BoardLayout,
  type BoardNote
} from './board-layout-state'

export type BoardKind =
  | 'free'
  | 'code'
  | 'design'
  | 'docs'
  | 'research'
  | 'operation'
  | 'content'
  | 'decision'
  | 'pipeline'
  | 'compare'
  | 'eval'
  | 'custom'

export const BOARD_TEMPLATES: { kind: BoardKind; label: string; description: string }[] = [
  {
    kind: 'free',
    label: '자유 보드',
    description: '빈 캔버스에서 터미널과 카드를 직접 배치합니다'
  },
  { kind: 'code', label: '코드', description: '진행 단계 칸반, 브랜치별 Git 상태, 작업 창' },
  {
    kind: 'design',
    label: '기획과 디자인',
    description: 'Figma 시안, 로컬 미리보기, 기획 문서를 한 화면에'
  },
  { kind: 'docs', label: '문서 작업', description: '문서와 터미널을 나란히 두고 읽고 수정합니다' },
  {
    kind: 'research',
    label: '리서치',
    description: '질문 하나에 여러 모델의 답을 모아 결론을 정리합니다'
  },
  { kind: 'operation', label: '현장 운영', description: '단계별 체크리스트와 문제 대응표' },
  { kind: 'content', label: '콘텐츠', description: '기획부터 게시까지 칸반과 자산' },
  { kind: 'decision', label: '의사결정', description: '질문, 승인 대기, 결정 기록과 근거 문서' },
  {
    kind: 'pipeline',
    label: '모델 파이프라인',
    description: '계획, 실행, 교차 검토 창을 연결 규칙으로 잇습니다'
  },
  {
    kind: 'compare',
    label: '비교 시험',
    description: '같은 과제를 여러 에이전트에 맡기고 결과를 비교합니다'
  },
  { kind: 'eval', label: '평가', description: '대표 과제로 설정이나 모델 변경 전후를 비교합니다' }
]

export type TemplateWorktree = { id: string; label: string }

export type TemplateArea = { name: string; x: number; y: number; w: number; h: number }
export type TemplatePiece = { area: number; note: BoardNote; at: BoardCardGeometry }
/** Arrows between pieces (by index) with the rule the two windows follow. */
export type TemplateLink = { from: number; to: number; rule: string; label?: string }
/** Agents a template can open in a window place. */
export type SlotAgent = 'claude' | 'codex' | 'antigravity' | 'grok'
/** A window place: filled at creation with an existing terminal, a new one, or left as a marked spot. */
export type TemplateSlot = {
  area: number
  role: string
  agent: SlotAgent
  at: BoardCardGeometry
  /** First message a new terminal gets; the user can edit it in the dialog. */
  prompt: string
  /** The place's fixed name for the default relay; the shown role can be renamed without breaking its lines. */
  key?: string
  /** What the node takes on in the default relay; editable in the dialog. */
  scope?: string
}
export type TemplatePlan = {
  areas: TemplateArea[]
  pieces: TemplatePiece[]
  links?: TemplateLink[]
  slots?: TemplateSlot[]
}

/** Areas, cards and window places of a built-in kind. */
export function templatePlan(kind: BoardKind, worktrees: TemplateWorktree[] = []): TemplatePlan {
  return withTeamCards(
    kind,
    withRelaySlots(kind, { ...plan(kind, worktrees), slots: TEMPLATE_SLOTS[kind] ?? [] })
  )
}

/** Every built-in kind but free starts with the teamwork cards in their own area at the right; each can be removed. */
function withTeamCards(kind: BoardKind, base: TemplatePlan): TemplatePlan {
  if (kind === 'free') {
    return base
  }
  const x = Math.max(0, ...base.areas.map((area) => area.x + area.w)) + 80
  const area = base.areas.length
  const at = (y: number, h: number): BoardCardGeometry => ({ x: x + 20, y: y + 50, w: 480, h })
  return {
    ...base,
    areas: [...base.areas, { name: '협업 현황', x, y: 0, w: 520, h: 940 }],
    pieces: [
      ...base.pieces,
      { area, note: { kind: 'decisions', items: [] }, at: at(0, 380) },
      { area, note: { kind: 'shared', items: [] }, at: at(440, 420) }
    ]
  }
}

/** Zoom that shows the whole layout on a typical board screen. */
function fitViewport(plan: TemplatePlan): BoardLayout['viewport'] {
  const rects = [...plan.areas, ...plan.pieces.map((piece) => piece.at)]
  if (rects.length === 0) {
    return { x: 40, y: 40, zoom: 0.6 }
  }
  const w = Math.max(...rects.map((rect) => rect.x + rect.w))
  const h = Math.max(...rects.map((rect) => rect.y + rect.h))
  const zoom = Math.min(0.6, Math.max(0.2, Math.min(1300 / w, 700 / h)))
  return { x: 40, y: 60, zoom: Math.round(zoom * 100) / 100 }
}

/** A new board laid out for one kind of work; only extra boards are made here, so terminals are never auto-added. */
export function buildTemplateBoard(
  kind: BoardKind,
  name: string,
  worktrees: TemplateWorktree[] = [],
  custom?: TemplatePlan
): BoardLayout {
  const board: BoardLayout = { ...emptyBoardLayout(name, false), kind }
  const chosen = custom ?? templatePlan(kind, worktrees)
  const { areas, pieces, links = [] } = chosen
  const keys: string[] = []
  const categories: BoardCategory[] = areas.map((area, index) => ({
    id: newBoardId(),
    name: area.name,
    color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
    anchor: { x: area.x, y: area.y },
    rect: { x: area.x, y: area.y, w: area.w, h: area.h }
  }))
  for (const piece of pieces) {
    const key = `${NOTE_KEY_PREFIX}${newBoardId()}`
    keys.push(key)
    board.notes[key] = piece.note
    board.cards[key] = piece.at
    board.categoryOf[key] = categories[piece.area]?.id ?? null
  }
  board.links = links
    .filter((link) => keys[link.from] && keys[link.to])
    .map((link) => ({
      id: newBoardId(),
      from: keys[link.from],
      to: keys[link.to],
      rule: link.rule,
      trigger: 'on-finish' as const,
      ...(link.label ? { label: link.label } : {})
    }))
  return { ...board, categories, viewport: fitViewport(chosen) }
}
