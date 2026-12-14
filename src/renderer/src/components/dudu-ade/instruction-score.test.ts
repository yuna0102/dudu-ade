import { describe, expect, it } from 'vitest'
import { estimateTokens, scoreInstruction } from './instruction-score'

describe('scoreInstruction', () => {
  it('gives a short tidy file full marks', () => {
    expect(scoreInstruction('# 규칙\n\n- 답은 한국어로\n- 결론 먼저\n')).toEqual({
      score: 100,
      tokens: expect.any(Number),
      issues: []
    })
  })

  it('takes points for size, repeats, dated add-ons and emphasis, biggest first', () => {
    const big = '가'.repeat(6000)
    const text = [
      big,
      '- 커밋은 사용자가 말할 때만 합니다',
      '- 커밋은 사용자가 말할 때만 합니다',
      '새 규칙 (1104 추가)',
      '반드시 '.repeat(12)
    ].join('\n')
    const result = scoreInstruction(text)
    expect(result.issues[0].label).toContain('크기')
    expect(result.issues.map((issue) => issue.label)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('반복'),
        expect.stringContaining('날짜'),
        expect.stringContaining('강조어')
      ])
    )
    expect(result.score).toBeLessThan(70)
  })

  it('counts Korean as about a token per syllable', () => {
    expect(estimateTokens('안녕하세요')).toBe(5)
    expect(estimateTokens('abcdefgh')).toBe(2)
  })
})
