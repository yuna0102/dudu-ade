import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp' },
  ipcMain: { handle: vi.fn() },
  dialog: {}
}))

describe('code board data', () => {
  it('finds recent file edits in log lines and skips agent memory', async () => {
    const { editsInLines } = await import('./agent-activity')
    const line = (file: string, at: string, name = 'Edit') =>
      JSON.stringify({
        timestamp: at,
        message: { content: [{ type: 'tool_use', name, input: { file_path: file } }] }
      })
    const text = [
      line('/r/a.ts', '2026-12-11T08:00:00Z'),
      line('/r/old.ts', '2026-12-11T06:00:00Z'),
      line('/Users/x/.claude/memory/m.md', '2026-12-11T08:01:00Z'),
      line('/r/b.ts', '2026-12-11T08:02:00Z', 'Read'),
      'not json'
    ].join('\n')
    const edits = editsInLines(text, Date.parse('2026-12-11T07:30:00Z'))
    expect(edits.map((e) => e.file)).toEqual(['/r/a.ts'])
  })

  it('reads git log lines and gh PRs', async () => {
    const { parseGitLog, parsePrs } = await import('./git-graph')
    const commits = parseGitLog(
      `abc1234\x1fdef5678 9999999\x1fHEAD -> main, origin/main, tag: v1\x1fMerge x\x1fdev\x1f1700000000\nbad line`
    )
    expect(commits).toEqual([
      {
        hash: 'abc1234',
        parents: ['def5678', '9999999'],
        refs: ['main', 'origin/main', '#v1'],
        subject: 'Merge x',
        author: 'dev',
        at: 1700000000000
      }
    ])
    const prs = parsePrs([
      {
        number: 4,
        headRefName: 'feat/a',
        state: 'OPEN',
        reviewDecision: 'REVIEW_REQUIRED',
        statusCheckRollup: [{ conclusion: 'FAILURE' }]
      },
      {
        number: 5,
        headRefName: 'feat/b',
        state: 'MERGED',
        statusCheckRollup: [{ conclusion: 'SUCCESS' }]
      },
      { headRefName: 'x' }
    ])
    expect(prs.map((p) => [p.number, p.state, p.checks])).toEqual([
      [4, 'OPEN', 'fail'],
      [5, 'MERGED', 'pass']
    ])
  })

  it('lets a code card read only code files inside open projects or ones the user picked', async () => {
    const { isReadableCodePath } = await import('./code-files')
    const allowed = { roots: ['/work/app'], approved: new Set(['/elsewhere/q.sql']) }
    expect(isReadableCodePath('/work/app/db/m.sql', allowed)).toBe(true)
    expect(isReadableCodePath('/elsewhere/q.sql', allowed)).toBe(true)
    expect(isReadableCodePath('/work/app/../secret.sql', allowed)).toBe(false)
    expect(isReadableCodePath('/work/app/photo.png', allowed)).toBe(false)
    expect(isReadableCodePath('/other/m.sql', allowed)).toBe(false)
    expect(isReadableCodePath('relative.sql', allowed)).toBe(false)
    expect(isReadableCodePath('/wt/x/.dudu-relay/ab12/next.json', allowed)).toBe(true)
    // A node's result file is read to tell when the node is done; deeper paths stay closed.
    expect(isReadableCodePath('/wt/x/.dudu-relay/ab12/1-plan.md', allowed)).toBe(true)
    expect(isReadableCodePath('/wt/x/.dudu-relay/ab12/sub/x.md', allowed)).toBe(false)
  })
})
