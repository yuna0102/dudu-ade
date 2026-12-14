import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

describe('parseBranches', () => {
  it('reads current, upstream, ahead and behind, and gone upstreams', async () => {
    const { parseBranches } = await import('./git-branches')
    const row = (...fields: string[]): string => fields.join('\u0000')
    const rows = parseBranches(
      [
        row('dev', '*', 'origin/dev', '[ahead 2, behind 1]', 'fix login', '1765670400'),
        row('feat/x', ' ', 'origin/feat/x', '[gone]', 'wip', '1765584000'),
        row('local', ' ', '', '', 'try', '1765497600'),
        ''
      ].join('\n')
    )
    expect(rows[0]).toEqual({
      name: 'dev',
      current: true,
      upstream: 'origin/dev',
      ahead: 2,
      behind: 1,
      gone: false,
      subject: 'fix login',
      at: 1765670400000
    })
    expect(rows[1]).toMatchObject({ name: 'feat/x', current: false, gone: true })
    expect(rows[2]).toMatchObject({ upstream: null, ahead: 0 })
  })
})
