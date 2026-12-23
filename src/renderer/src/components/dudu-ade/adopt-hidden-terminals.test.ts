import { expect, it } from 'vitest'
import { hiddenTabs } from './adopt-hidden-terminals'

it('finds the tabs of running programs nobody shows, and leaves programs without a tab alone', () => {
  const found = hiddenTabs(
    [
      { worktreeId: 'w', ptyId: 'p1' },
      { worktreeId: 'w', ptyId: 'p2' },
      { worktreeId: 'w', ptyId: 'gone' },
      { worktreeId: 'x', ptyId: null }
    ],
    { w: [{ id: 't1', ptyId: 'p1' }, { id: 't2', ptyId: 'p2' }, { id: 't3' }] }
  )
  expect([...found]).toEqual([['w', ['t1', 't2']]])
})
