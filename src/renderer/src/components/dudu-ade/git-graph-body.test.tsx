// @vitest-environment happy-dom

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/store', () => ({
  useAppStore: (select: (s: unknown) => unknown) =>
    select({
      repos: [{ id: 'r', displayName: 'repo', path: '/repo' }],
      worktreesByRepo: { r: [{ id: 'w', repoId: 'r', path: '/repo', displayName: 'main' }] }
    })
}))

afterEach(cleanup)

describe('git flow card', () => {
  it('draws a row per commit once the history arrives', async () => {
    ;(window as unknown as { api: unknown }).api = {
      shell: {
        duduAdeGitGraph: vi.fn().mockResolvedValue({
          commits: [
            {
              hash: 'aaaaaaa1',
              parents: ['bbbbbbb2'],
              refs: ['main'],
              subject: '두 번째 커밋',
              author: 'a',
              at: Date.now()
            },
            {
              hash: 'bbbbbbb2',
              parents: [],
              refs: [],
              subject: '첫 커밋',
              author: 'a',
              at: Date.now()
            }
          ],
          prs: []
        })
      }
    }
    const { GitGraphBody } = await import('./GitGraphBody')
    render(<GitGraphBody repoPath={undefined} onRepo={() => undefined} />)
    await waitFor(() => expect(screen.getByText('두 번째 커밋')).toBeTruthy())
    expect(screen.getByText('첫 커밋')).toBeTruthy()
  })
})
