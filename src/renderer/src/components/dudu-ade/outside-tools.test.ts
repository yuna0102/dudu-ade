import { describe, expect, it } from 'vitest'
import { templatePlan } from './board-templates'
import { prLabel } from './use-outside-tools'

const pr = (over: object) =>
  ({ number: 7, branch: 'b', state: 'OPEN', review: null, checks: null, ...over }) as never

describe('outside tools', () => {
  it('says where a pull request stands in one line', () => {
    expect(prLabel(null).label).toBe('PR 없음')
    expect(prLabel(pr({ checks: 'running' }))).toEqual({ label: 'PR #7 CI 검사 중', tone: 'run' })
    expect(prLabel(pr({ checks: 'fail' })).tone).toBe('bad')
    expect(prLabel(pr({ checks: 'pass', review: 'APPROVED' })).label).toBe('PR #7 merge 준비 완료')
    expect(prLabel(pr({ checks: 'pass', review: 'CHANGES_REQUESTED' })).label).toBe(
      'PR #7 수정 요청'
    )
    expect(prLabel(pr({ checks: 'pass' })).label).toBe('PR #7 리뷰 대기')
    expect(prLabel(pr({ state: 'MERGED' })).label).toBe('PR #7 병합됨')
  })

  it('starts every template but free with the teamwork cards, in their own area', () => {
    const kinds = (kind: Parameters<typeof templatePlan>[0]) =>
      templatePlan(kind).pieces.map((p) => p.note.kind)
    expect(kinds('code')).toEqual(expect.arrayContaining(['decisions', 'tools', 'shared']))
    expect(kinds('design')).toEqual(expect.arrayContaining(['image', 'web', 'decisions']))
    expect(templatePlan('free').pieces.some((p) => p.note.kind === 'decisions')).toBe(false)
    const plan = templatePlan('code')
    const area = plan.areas.at(-1)!
    for (const piece of plan.pieces.filter((p) => p.note.kind === 'tools')) {
      expect(piece.at.x).toBeGreaterThanOrEqual(area.x)
      expect(piece.at.y + piece.at.h).toBeLessThanOrEqual(area.y + area.h)
    }
  })
})
