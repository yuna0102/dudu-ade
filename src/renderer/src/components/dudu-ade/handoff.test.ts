import { describe, expect, it } from 'vitest'
import { handoffText, presetOf } from './handoff'

describe('handoff text', () => {
  it('fills the five lines from the latest files of the sending window', () => {
    const text = handoffText({
      fromName: '구현',
      toName: '리뷰 QA',
      task: 'review',
      activity: [
        {
          paneKey: 'p',
          subagent: null,
          repo: '/r/app',
          repoName: 'app',
          branch: 'feat/a',
          files: [
            { path: 'a.ts', at: 1 },
            { path: 'b.ts', at: 2 }
          ],
          lastAt: 2
        }
      ]
    })
    const lines = text.split('\n')
    expect(lines).toHaveLength(6)
    expect(lines[0]).toBe('[넘김] 구현 -> 리뷰 QA')
    expect(lines[1]).toBe('대상: app, feat/a')
    expect(lines[2]).toBe('한 일: 최근 고친 파일 b.ts, a.ts')
    expect(lines[3]).toContain(presetOf('review').ask)
  })
  it('asks for the details when nothing was changed yet', () => {
    expect(handoffText({ fromName: 'A', toName: 'B', task: 'plan', activity: [] })).toContain(
      '대상: 확인 필요'
    )
  })
})
