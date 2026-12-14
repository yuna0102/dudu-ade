import { describe, expect, it } from 'vitest'
import { limitsLine, providerOf } from './AgentControls'

describe('agent controls', () => {
  it('maps a window model to the plan whose limits apply', () => {
    expect(providerOf('claude-opus-5-5')).toBe('claude')
    expect(providerOf('opus')).toBe('claude')
    expect(providerOf('gpt-6.2')).toBe('codex')
    expect(providerOf('gemini-4-neon')).toBe('antigravity')
    expect(providerOf('grok-4.7')).toBe('grok')
    expect(providerOf(null)).toBe('claude')
  })

  it('writes the 5-hour and weekly use, or says there is none', () => {
    const window = (usedPercent: number) => ({
      usedPercent,
      windowMinutes: 300,
      resetsAt: null,
      resetDescription: null
    })
    expect(
      limitsLine({ provider: 'claude', session: window(41.6), weekly: window(12) } as never)
    ).toBe('5시간 42%, 주간 12%')
    expect(limitsLine(null)).toBe('사용량 정보 없음')
  })
})
