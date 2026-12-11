import { describe, expect, it } from 'vitest'
import { BOARD_TEMPLATES, buildTemplateBoard } from './board-templates'
import { figmaEmbedUrl } from './figma-embed'

describe('board templates', () => {
  it('builds every kind with areas that hold their starter cards', () => {
    for (const { kind } of BOARD_TEMPLATES) {
      const board = buildTemplateBoard(kind, kind, [{ id: 'r::/a', label: 'a' }])
      expect(board.kind).toBe(kind)
      expect(board.autoAddTerminals).toBe(false)
      const areaIds = new Set(board.categories.map((c) => c.id))
      for (const key of Object.keys(board.notes)) {
        expect(board.cards[key]).toBeDefined()
        expect(areaIds.has(board.categoryOf[key] as string)).toBe(true)
      }
    }
    expect(buildTemplateBoard('free', 'x').categories).toEqual([])
  })

  it('puts every window place inside its own area and no template text names a model or team role', async () => {
    const { templatePlan } = await import('./board-templates')
    for (const { kind } of BOARD_TEMPLATES) {
      const plan = templatePlan(kind, [])
      for (const slot of plan.slots ?? []) {
        const area = plan.areas[slot.area]
        expect(slot.at.x).toBeGreaterThanOrEqual(area.x)
        expect(slot.at.y).toBeGreaterThanOrEqual(area.y)
        expect(slot.at.x + slot.at.w).toBeLessThanOrEqual(area.x + area.w)
        expect(slot.at.y + slot.at.h).toBeLessThanOrEqual(area.y + area.h)
      }
      const words = JSON.stringify([plan, BOARD_TEMPLATES])
      expect(words).not.toMatch(
        /Fable|Opus|Gemini|Grok 답|지금까지 쓰던/
      )
    }
  })

  it('gives the code board the dev-line columns and one git card per worktree', () => {
    const board = buildTemplateBoard('code', '코드', [
      { id: 'r::/a', label: 'a' },
      { id: 'r::/b', label: 'b' }
    ])
    const notes = Object.values(board.notes)
    expect(notes.find((n) => n.kind === 'kanban')?.columns).toEqual([
      '질문',
      '구현',
      '테스트',
      '수정',
      '코드 리뷰',
      '승인 대기',
      '완료'
    ])
    expect(notes.filter((n) => n.kind === 'git').map((n) => n.worktreeId)).toEqual([
      'r::/a',
      'r::/b'
    ])
  })
})

describe('figmaEmbedUrl', () => {
  it('turns Figma file and prototype links into embed links only', () => {
    expect(figmaEmbedUrl('https://www.figma.com/design/AbC123/App?node-id=1-2')).toBe(
      'https://embed.figma.com/design/AbC123/App?node-id=1-2&embed-host=dudu-ade'
    )
    expect(figmaEmbedUrl('https://www.figma.com/proto/AbC123/App')).toBe(
      'https://embed.figma.com/proto/AbC123/App?embed-host=dudu-ade'
    )
    expect(figmaEmbedUrl('http://localhost:5173')).toBeNull()
    expect(figmaEmbedUrl('https://figma.com.evil.example/design/x')).toBeNull()
  })
})

describe('ai board layout', () => {
  it('lays out areas side by side, drops unknown kinds, and links first cards', async () => {
    const { layoutAiBoard } = await import('./board-ai-layout')
    const laid = layoutAiBoard({
      name: '명세 흐름',
      areas: [
        { name: '명세', cards: [{ kind: 'text', text: '명세 문서' }, { kind: 'bogus' }] },
        {
          name: '진행',
          cards: [{ kind: 'kanban', columns: ['할 일', '하는 중', '끝'], items: ['첫 일'] }]
        },
        {
          name: '승인',
          cards: [
            { kind: 'checklist', items: ['확인'] },
            { kind: 'web', url: 'javascript:alert(1)' }
          ]
        }
      ],
      links: [
        { fromArea: 0, toArea: 1, rule: '명세가 끝나면 넘긴다' },
        { fromArea: 5, toArea: 1, rule: 'x' }
      ]
    })
    expect(laid?.name).toBe('명세 흐름')
    expect(laid?.plan.areas.map((a) => a.name)).toEqual(['명세', '진행', '승인'])
    expect(laid?.plan.pieces).toHaveLength(4)
    expect(laid!.plan.areas[1].x).toBeGreaterThan(laid!.plan.areas[0].x + laid!.plan.areas[0].w - 1)
    expect(laid?.plan.pieces.find((p) => p.note.kind === 'web')?.note.url).toBe('')
    expect(laid?.plan.links).toEqual([{ from: 0, to: 1, rule: '명세가 끝나면 넘긴다' }])
    const board = buildTemplateBoard('custom', laid!.name, [], laid!.plan)
    expect(board.links).toHaveLength(1)
    expect(
      layoutAiBoard({ areas: [{ name: '구현', cards: [{ kind: 'window', text: '구현' }] }] })?.plan
        .slots
    ).toEqual([
      { area: 0, role: '구현', agent: 'claude', at: { x: 20, y: 50, w: 640, h: 400 }, prompt: '' }
    ])
    expect(layoutAiBoard({ areas: [] })).toBeNull()
  })
})
