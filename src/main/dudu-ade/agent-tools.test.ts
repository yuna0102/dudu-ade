import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

describe('agent tool uses', () => {
  it('sorts tool calls into GitHub, Figma, Chrome and Linear', async () => {
    const { classifyToolUse } = await import('./agent-tools')
    expect(classifyToolUse('Bash', { command: 'gh pr checks 12' })).toEqual({
      tool: 'github',
      detail: 'gh pr checks 12'
    })
    expect(classifyToolUse('Bash', { command: 'git push -u origin feat/x' })?.tool).toBe('github')
    expect(classifyToolUse('Bash', { command: 'ls -la' })).toBeNull()
    expect(classifyToolUse('mcp__plugin_figma_figma__get_screenshot', {})).toEqual({
      tool: 'figma',
      detail: 'get_screenshot'
    })
    expect(classifyToolUse('mcp__claude-in-chrome__navigate', {})?.tool).toBe('chrome')
    expect(classifyToolUse('mcp__claude_ai_Linear__save_issue', {})?.tool).toBe('linear')
    expect(classifyToolUse('Read', { file_path: '/a' })).toBeNull()
    expect(classifyToolUse('Skill', { skill: 'dudu-writing' })).toEqual({
      tool: 'skill',
      detail: 'dudu-writing'
    })
  })

  it('reads only recent tool calls from log lines', async () => {
    const { toolUsesInLines } = await import('./agent-tools')
    const line = (at: string, name: string, input: unknown): string =>
      JSON.stringify({ timestamp: at, message: { content: [{ type: 'tool_use', name, input }] } })
    const text = [
      line('2026-12-14T00:00:00Z', 'Bash', { command: 'gh pr create' }),
      line('2026-12-14T02:00:00Z', 'mcp__plugin_figma_figma__get_design_context', {}),
      'not json "tool_use"'
    ].join('\n')
    const uses = toolUsesInLines('p', text, Date.parse('2026-12-14T01:00:00Z'))
    expect(uses).toEqual([
      {
        paneKey: 'p',
        tool: 'figma',
        detail: 'get_design_context',
        at: Date.parse('2026-12-14T02:00:00Z')
      }
    ])
  })
})
