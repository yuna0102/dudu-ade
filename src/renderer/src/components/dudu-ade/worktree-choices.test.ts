import { describe, expect, it, vi } from 'vitest'

vi.mock('@/store', () => ({ useAppStore: vi.fn() }))

describe('workspace choices', () => {
  it('names each workspace by repository and branch, main checkout first, duplicates told apart', async () => {
    const { worktreeChoices } = await import('./worktree-choices')
    const choices = worktreeChoices(
      [
        { id: 'a', displayName: 'loopit-app', path: '/p/loopit-app' },
        { id: 'b', displayName: 'stagecut', path: '/p/stagecut' }
      ],
      {
        a: [
          {
            id: 'a1',
            repoId: 'a',
            path: '/p/loopit-app-wt',
            displayName: 'x',
            branch: 'refs/heads/dev'
          },
          {
            id: 'a0',
            repoId: 'a',
            path: '/p/loopit-app',
            displayName: 'main',
            branch: 'refs/heads/main',
            isMainWorktree: true
          },
          {
            id: 'a2',
            repoId: 'a',
            path: '/p/loopit-app-wt2',
            displayName: 'y',
            branch: 'refs/heads/dev'
          }
        ],
        b: [{ id: 'b0', repoId: 'b', path: '/p/stagecut', displayName: 'main', branch: null }]
      }
    )
    expect(choices.map((c) => c.label)).toEqual([
      'loopit-app / main',
      'loopit-app / dev (loopit-app-wt)',
      'loopit-app / dev (loopit-app-wt2)',
      'stagecut / main'
    ])
  })
})
