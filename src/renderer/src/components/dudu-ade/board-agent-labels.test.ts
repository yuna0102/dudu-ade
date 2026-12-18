import { describe, expect, it } from 'vitest'
import { agentBucket, modelDistribution, modelFamily, modelShortLabel } from './board-agent-labels'

describe('board agent labels', () => {
  it('names model families shortly, including Fable and Gemini models', () => {
    expect(modelShortLabel('claude-opus-5-5')).toBe('Opus')
    expect(modelShortLabel('claude-sonnet-4-5-20250929')).toBe('Sonnet')
    expect(modelShortLabel('claude-haiku-4-5')).toBe('Haiku')
    expect(modelShortLabel('claude-fable-5-1')).toBe('Fable')
    expect(modelFamily('claude-fable-5-1')).toBe('fable')
    expect(modelFamily('gemini-4-neon')).toBe('gemini')
    expect(modelShortLabel('gemini-4-neon')).toBe('Neon')
    expect(modelShortLabel('Gemini 3.7 Flash')).toBe('Flash')
    expect(modelShortLabel('pro')).toBe('Gemini Pro')
    expect(modelShortLabel('Antigravity')).toBe('Gemini')
    expect(modelFamily('gpt-5')).toBe('codex')
    expect(modelShortLabel('gpt-5')).toBe('gpt-5')
  })

  it('summarizes a category model mix, most used first', () => {
    expect(
      modelDistribution(['claude-opus-5-5', 'claude-fable-5-1', 'claude-opus-5-5', null])
    ).toBe('Opus 2, Fable 1')
  })

  it('buckets states for the mission map', () => {
    expect(agentBucket('working')).toBe('working')
    expect(agentBucket('permission')).toBe('attention')
    expect(agentBucket('done')).toBe('waiting')
    expect(agentBucket(undefined)).toBe('waiting')
  })
})
