import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

import {
  claudeProjectDirName,
  effortFromCommand,
  envValue,
  lastAssistantModel,
  lastAssistantReply,
  modelFlagFromCommand,
  parseAgentProcesses,
  parseClaudeProcesses
} from './terminal-agent-models'

describe('terminal agent models', () => {
  it('finds claude CLI processes only', () => {
    const ps = [
      '  101 claude -n IG --effort medium --resume abc',
      '  102 /usr/local/bin/claude --resume x',
      '  103 node /tmp/claude-helper.js',
      '  104 zsh'
    ].join('\n')
    expect(parseClaudeProcesses(ps).map((entry) => entry.pid)).toEqual([101, 102])
    expect(effortFromCommand('claude -n IG --effort medium --resume abc')).toBe('medium')
    expect(effortFromCommand('claude --resume abc')).toBeNull()
  })

  it('reads env vars out of ps eww output', () => {
    const line = '101 claude --resume a ORCA_PANE_KEY=tab-1:leaf-2 CLAUDE_CONFIG_DIR=/x/.c HOME=/h'
    expect(envValue(line, 'ORCA_PANE_KEY')).toBe('tab-1:leaf-2')
    expect(envValue(line, 'CLAUDE_CONFIG_DIR')).toBe('/x/.c')
    expect(envValue(line, 'MISSING')).toBeNull()
  })

  it('maps a cwd to the Claude Code project folder name', () => {
    expect(claudeProjectDirName('/Users/me/projects/houme_agent/a.b')).toBe(
      '-Users-me-projects-houme-agent-a-b'
    )
  })

  it('takes the newest real assistant model from a log tail', () => {
    const tail = [
      '{"type":"assistant","message":{"model":"claude-opus-5-5","content":"hi"}}',
      '{"type":"user","message":{"content":"x"}}',
      '{"type":"assistant","message":{"model":"claude-fable-5-1"}}',
      '{"type":"assistant","message":{"model":"<synthetic>"}}',
      '{"type":"user"'
    ].join('\n')
    expect(lastAssistantModel(tail)).toBe('claude-fable-5-1')
    expect(lastAssistantModel('{"type":"user"}')).toBeNull()
  })

  it('takes the last words the agent wrote, not a tool call, a helper or filler', () => {
    const say = (text: string, extra = {}, model = 'claude-opus-5-6'): string =>
      JSON.stringify({
        type: 'assistant',
        timestamp: '2026-12-30T05:41:24.838Z',
        message: { role: 'assistant', model, content: [{ type: 'text', text }] },
        ...extra
      })
    const call = JSON.stringify({
      type: 'assistant',
      message: { role: 'assistant', model: 'm', content: [{ type: 'tool_use', name: 'Bash' }] }
    })
    const tail = [
      say('먼저 봅니다.'),
      say('숙소 5곳을 정리했습니다.'),
      call,
      say('helper', { isSidechain: true }),
      say('No response requested.', {}, '<synthetic>'),
      '{"type":"assistant","message":{"con'
    ].join('\n')
    expect(lastAssistantReply(tail)).toEqual({
      text: '숙소 5곳을 정리했습니다.',
      at: Date.parse('2026-12-30T05:41:24.838Z')
    })
    expect(lastAssistantReply(call)).toBeNull()
  })

  it('detects interactive agy, codex and grok processes while skipping headless agy subcommands', () => {
    const ps = [
      '  201 /Users/me/.local/bin/agy --model pro --effort high',
      '  202 /Users/me/.local/bin/agy usage --json',
      '  203 /Users/me/.local/bin/agy models',
      '  204 /Users/me/.local/bin/agy -p "/usage" --output-format json',
      '  205 /opt/homebrew/bin/codex --model gpt-5.4',
      '  206 grok',
      '  207 claude -n head --model fable',
      '  208 /Users/me/.local/bin/agy "fix login bug with -m fake"'
    ].join('\n')
    expect(parseAgentProcesses(ps).map((entry) => [entry.pid, entry.agent])).toEqual([
      [201, 'antigravity'],
      [205, 'codex'],
      [206, 'grok'],
      [207, 'claude'],
      [208, 'antigravity']
    ])
    expect(effortFromCommand('/Users/me/.local/bin/agy --model pro --effort xhigh')).toBe('xhigh')
    expect(modelFlagFromCommand('/Users/me/.local/bin/agy --model pro "fix -m fake"')).toBe('pro')
    expect(modelFlagFromCommand('/Users/me/.local/bin/agy "fix -m fake --model nope"')).toBeNull()
  })
})
