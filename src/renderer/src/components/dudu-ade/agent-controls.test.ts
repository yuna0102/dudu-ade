import { describe, expect, it } from 'vitest'
import { limitsLine, providerOf } from './AgentControls'
import { agentOfModel, usageBucketLines } from './antigravity-models'
import { buildAgentLaunchFlags } from './launch-agent-window'

describe('agent controls', () => {
  it('maps a window model to the plan whose limits apply', () => {
    expect(providerOf('claude-opus-5-5')).toBe('claude')
    expect(providerOf('opus')).toBe('claude')
    expect(providerOf('gpt-6.2')).toBe('codex')
    expect(providerOf('gemini-4-neon')).toBe('antigravity')
    expect(providerOf('grok-4.7')).toBe('grok')
    expect(providerOf(null)).toBe('claude')
    expect(agentOfModel({ agent: 'antigravity', model: 'Claude Opus 4.6 (Thinking)' })).toBe(
      'antigravity'
    )
    expect(agentOfModel({ agent: 'antigravity', model: null })).toBe('antigravity')
  })

  it('writes the 5-hour and weekly use, or Antigravity buckets when windows are absent', () => {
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
    const agyLimits = {
      provider: 'antigravity',
      session: null,
      weekly: null,
      buckets: [
        {
          name: 'Gemini Pro · Weekly',
          group: 'Gemini Pro',
          windowMinutes: 10_080,
          usedPercent: 34,
          resetsAt: null,
          resetDescription: null
        },
        {
          name: 'Gemini Flash',
          group: 'Gemini Flash',
          windowMinutes: 300,
          usedPercent: 12,
          resetsAt: null,
          resetDescription: null
        }
      ]
    } as never
    expect(limitsLine(agyLimits)).toBe('Gemini Pro (주간) 34%, Gemini Flash (5시간) 12%')
    expect(usageBucketLines(agyLimits)).toHaveLength(2)
  })

  it('builds CLI launch flags for Claude, Antigravity and Codex', () => {
    expect(
      buildAgentLaunchFlags({ agent: 'claude', name: '구현', model: 'opus', effort: 'high' })
    ).toBe("-n '구현' --model 'opus' --effort 'high'")
    expect(
      buildAgentLaunchFlags({
        agent: 'antigravity',
        name: '리뷰 QA',
        model: 'gemini-4-neon',
        effort: 'xhigh'
      })
    ).toBe("--model 'gemini-4-neon' --effort 'xhigh'")
    expect(buildAgentLaunchFlags({ agent: 'codex', name: '테스트', model: 'gpt-5.4' })).toBe(
      "--model 'gpt-5.4'"
    )
  })
})
